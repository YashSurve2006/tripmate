package com.tripmate.app.ocr

import android.app.Activity
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.ParcelFileDescriptor
import androidx.activity.ComponentActivity
import androidx.exifinterface.media.ExifInterface
import com.facebook.react.bridge.ActivityEventListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.WritableArray
import com.facebook.react.bridge.WritableMap
import com.google.android.gms.common.ConnectionResult
import com.google.android.gms.common.GoogleApiAvailability
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.documentscanner.GmsDocumentScannerOptions
import com.google.mlkit.vision.documentscanner.GmsDocumentScanning
import com.google.mlkit.vision.documentscanner.GmsDocumentScanningResult
import com.google.mlkit.vision.text.Text
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import java.io.File
import java.io.FileOutputStream
import java.io.InputStream
import java.util.concurrent.Executors
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sqrt

class TripMateOcrModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  private val executor = Executors.newSingleThreadExecutor()
  private val textRecognizer by lazy {
    TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
  }

  private var pendingScannerPromise: Promise? = null

  companion object {
    const val NAME = "TripMateOcr"
    private const val DOC_SCANNER_REQUEST_CODE = 48291
    private const val MAX_PDF_PAGES = 3
  }

  private val activityEventListener: ActivityEventListener = object : BaseActivityEventListener() {
    override fun onActivityResult(
      activity: Activity,
      requestCode: Int,
      resultCode: Int,
      data: Intent?
    ) {
      if (requestCode != DOC_SCANNER_REQUEST_CODE) return
      val promise = pendingScannerPromise ?: return
      pendingScannerPromise = null

      if (resultCode == Activity.RESULT_CANCELED) {
        promise.reject("SCANNER_CANCELLED", "Document scan was cancelled.")
        return
      }

      if (resultCode != Activity.RESULT_OK || data == null) {
        promise.reject("SCANNER_FAILED", "Document scanner did not return a valid image.")
        return
      }

      try {
        val result = GmsDocumentScanningResult.fromActivityResultIntent(data)
        val pages = result?.pages
        if (pages.isNullOrEmpty()) {
          promise.reject("SCANNER_EMPTY", "No scanned receipt page was returned.")
          return
        }

        val scannedUri = pages[0].imageUri
        // Copy scanned page to app cache so URI stays readable reliably
        val cacheFile = File(reactContext.cacheDir, "mlkit_scan_${System.currentTimeMillis()}.jpg")
        reactContext.contentResolver.openInputStream(scannedUri)?.use { input ->
          FileOutputStream(cacheFile).use { output ->
            input.copyTo(output)
          }
        } ?: run {
          promise.reject("SCANNER_IO_ERROR", "Could not read scanned image stream.")
          return
        }

        val map = Arguments.createMap().apply {
          putString("uri", Uri.fromFile(cacheFile).toString())
          putString("fileName", cacheFile.name)
          putDouble("fileSizeBytes", cacheFile.length().toDouble())
          putInt("pageCount", pages.size)
        }
        promise.resolve(map)
      } catch (e: Exception) {
        promise.reject("SCANNER_ERROR", e.message ?: "Failed to process scanned receipt.", e)
      }
    }
  }

  init {
    reactContext.addActivityEventListener(activityEventListener)
  }

  override fun getName(): String = NAME

  override fun invalidate() {
    reactContext.removeActivityEventListener(activityEventListener)
    pendingScannerPromise = null
    try {
      textRecognizer.close()
    } catch (_: Exception) {
    }
    executor.shutdownNow()
    super.invalidate()
  }

  @ReactMethod
  fun isAvailable(promise: Promise) {
    try {
      val gmsAvailable = try {
        GoogleApiAvailability.getInstance()
          .isGooglePlayServicesAvailable(reactContext) == ConnectionResult.SUCCESS
      } catch (_: Throwable) {
        false
      }

      val map = Arguments.createMap().apply {
        putBoolean("available", true)
        putBoolean("mlKitText", true)
        putBoolean("documentScanner", gmsAvailable)
        putBoolean("pdfRenderer", true)
        putString("platform", "android")
      }
      promise.resolve(map)
    } catch (e: Exception) {
      promise.reject("AVAILABILITY_ERROR", e.message, e)
    }
  }

  @ReactMethod
  fun launchDocumentScanner(promise: Promise) {
    val activity = reactContext.currentActivity
    if (activity == null) {
      promise.reject("NO_ACTIVITY", "Active Android activity is required to open document scanner.")
      return
    }
    if (pendingScannerPromise != null) {
      promise.reject("SCANNER_BUSY", "Document scanner is already open.")
      return
    }

    val gmsStatus = try {
      GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(reactContext)
    } catch (_: Throwable) {
      ConnectionResult.SERVICE_MISSING
    }
    if (gmsStatus != ConnectionResult.SUCCESS) {
      promise.reject(
        "SCANNER_UNAVAILABLE",
        "Google Play Services Document Scanner is unavailable on this device. Please use Live Camera instead."
      )
      return
    }

    try {
      val options = GmsDocumentScannerOptions.Builder()
        .setGalleryImportAllowed(true)
        .setPageLimit(1)
        .setResultFormats(GmsDocumentScannerOptions.RESULT_FORMAT_JPEG)
        .setScannerMode(GmsDocumentScannerOptions.SCANNER_MODE_FULL)
        .build()

      val scanner = GmsDocumentScanning.getClient(options)
      pendingScannerPromise = promise

      scanner.getStartScanIntent(activity)
        .addOnSuccessListener { intentSender ->
          try {
            activity.startIntentSenderForResult(
              intentSender,
              DOC_SCANNER_REQUEST_CODE,
              null,
              0,
              0,
              0
            )
          } catch (e: Exception) {
            pendingScannerPromise = null
            promise.reject("SCANNER_LAUNCH_ERROR", e.message ?: "Failed to start document scanner.", e)
          }
        }
        .addOnFailureListener { e ->
          pendingScannerPromise = null
          promise.reject(
            "SCANNER_UNAVAILABLE",
            e.message ?: "ML Kit Document Scanner failed to initialize.",
            e
          )
        }
    } catch (e: Exception) {
      pendingScannerPromise = null
      promise.reject("SCANNER_INIT_ERROR", e.message ?: "Could not initialize document scanner.", e)
    }
  }

  @ReactMethod
  fun analyzeImageQuality(imageUri: String, promise: Promise) {
    executor.execute {
      try {
        val uri = parseUri(imageUri)
        val boundsOpts = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, boundsOpts) }

        val origW = boundsOpts.outWidth
        val origH = boundsOpts.outHeight
        if (origW <= 0 || origH <= 0) {
          promise.reject("INVALID_IMAGE", "Unable to read image dimensions. File may be corrupted or unsupported.")
          return@execute
        }

        // Subsample down to ~420px on longest side for fast pixel quality metrics
        val maxOrig = max(origW, origH)
        var sampleSize = 1
        while (maxOrig / sampleSize > 520) {
          sampleSize *= 2
        }

        val decodeOpts = BitmapFactory.Options().apply {
          inSampleSize = sampleSize
          inPreferredConfig = Bitmap.Config.ARGB_8888
        }
        val bitmap = openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, decodeOpts) }
        if (bitmap == null) {
          promise.reject("INVALID_IMAGE", "Failed to decode receipt image for quality inspection.")
          return@execute
        }

        val w = bitmap.width
        val h = bitmap.height
        val pixels = IntArray(w * h)
        bitmap.getPixels(pixels, 0, w, 0, 0, w, h)
        bitmap.recycle()

        val luma = DoubleArray(pixels.size)
        var sum = 0.0
        for (i in pixels.indices) {
          val p = pixels[i]
          val r = (p shr 16) and 0xFF
          val g = (p shr 8) and 0xFF
          val b = p and 0xFF
          val y = 0.299 * r + 0.587 * g + 0.114 * b
          luma[i] = y
          sum += y
        }
        val mean = sum / max(1, luma.size)

        var varSum = 0.0
        for (y in luma) {
          val d = y - mean
          varSum += d * d
        }
        val contrast = sqrt(varSum / max(1, luma.size))

        // Discrete 4-neighbor Laplacian variance for sharpness / blur detection
        var lapSum = 0.0
        var lapSqSum = 0.0
        var lapCount = 0
        for (row in 1 until h - 1) {
          val rowOffset = row * w
          for (col in 1 until w - 1) {
            val idx = rowOffset + col
            val lap = 4.0 * luma[idx] - luma[idx - 1] - luma[idx + 1] - luma[idx - w] - luma[idx + w]
            lapSum += lap
            lapSqSum += lap * lap
            lapCount++
          }
        }
        val lapMean = if (lapCount > 0) lapSum / lapCount else 0.0
        val sharpness = if (lapCount > 0) (lapSqSum / lapCount) - (lapMean * lapMean) else 0.0

        val minDim = min(origW, origH)
        val maxDim = max(origW, origH)
        val isBlurry = sharpness < 60.0
        val isTooDark = mean < 68.0
        val isOverexposed = mean > 232.0
        val isLowResolution = minDim < 480 || maxDim < 720
        val isLowContrast = contrast < 26.0

        val warnings = Arguments.createArray()
        if (isLowResolution) warnings.pushString("Low resolution image — move closer or capture a sharper photo.")
        if (isBlurry) warnings.pushString("Receipt appears blurry — OCR accuracy may be reduced.")
        if (isTooDark) warnings.pushString("Image is dark — try using flash or brighter lighting.")
        if (isOverexposed) warnings.pushString("Image is overexposed or washed out — avoid harsh glare.")
        if (isLowContrast && !isTooDark && !isOverexposed) {
          warnings.pushString("Low text contrast detected — enhancement will be applied before OCR.")
        }

        var overallScore = 1.0
        if (isLowResolution) overallScore -= 0.25
        if (isBlurry) overallScore -= 0.30
        if (isTooDark) overallScore -= 0.20
        if (isOverexposed) overallScore -= 0.20
        if (isLowContrast) overallScore -= 0.12
        overallScore = overallScore.coerceIn(0.1, 1.0)

        val result = Arguments.createMap().apply {
          putInt("width", origW)
          putInt("height", origH)
          putDouble("sharpnessScore", (sharpness * 10.0).roundToInt() / 10.0)
          putDouble("brightness", (mean * 10.0).roundToInt() / 10.0)
          putDouble("contrast", (contrast * 10.0).roundToInt() / 10.0)
          putBoolean("isBlurry", isBlurry)
          putBoolean("isTooDark", isTooDark)
          putBoolean("isOverexposed", isOverexposed)
          putBoolean("isLowResolution", isLowResolution)
          putBoolean("isLowContrast", isLowContrast)
          putArray("warnings", warnings)
          putDouble("overallScore", (overallScore * 100.0).roundToInt() / 100.0)
        }
        promise.resolve(result)
      } catch (e: Exception) {
        promise.reject("QUALITY_CHECK_ERROR", e.message ?: "Image quality analysis failed.", e)
      }
    }
  }

  @ReactMethod
  fun enhanceImageForOcr(imageUri: String, options: ReadableMap?, promise: Promise) {
    executor.execute {
      var working: Bitmap? = null
      var output: Bitmap? = null
      try {
        val uri = parseUri(imageUri)
        val maxDimension = if (options != null && options.hasKey("maxDimension")) {
          options.getInt("maxDimension").coerceIn(800, 3200)
        } else {
          2200
        }
        val extraRotate = if (options != null && options.hasKey("rotateDegrees")) {
          options.getDouble("rotateDegrees").toFloat()
        } else {
          0f
        }
        val contrast = if (options != null && options.hasKey("contrast")) {
          options.getDouble("contrast").toFloat().coerceIn(0.5f, 2.5f)
        } else {
          1.22f
        }
        val brightness = if (options != null && options.hasKey("brightness")) {
          options.getDouble("brightness").toFloat().coerceIn(-100f, 100f)
        } else {
          8f
        }
        val grayscale = options != null && options.hasKey("grayscale") && options.getBoolean("grayscale")

        // Read EXIF orientation safely
        val exifDegrees = readExifRotation(uri)

        // Decode with bounded inSampleSize to avoid OOM on 50MP camera photos
        val boundsOpts = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, boundsOpts) }
        val rawW = boundsOpts.outWidth
        val rawH = boundsOpts.outHeight
        if (rawW <= 0 || rawH <= 0) {
          promise.reject("INVALID_IMAGE", "Could not read image dimensions for enhancement.")
          return@execute
        }

        var inSampleSize = 1
        while (max(rawW, rawH) / inSampleSize > maxDimension * 1.6) {
          inSampleSize *= 2
        }

        val decodeOpts = BitmapFactory.Options().apply {
          this.inSampleSize = inSampleSize
          inPreferredConfig = Bitmap.Config.ARGB_8888
        }
        working = openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, decodeOpts) }
        if (working == null) {
          promise.reject("DECODE_ERROR", "Failed to decode receipt image.")
          return@execute
        }

        // Apply EXIF + manual rotation
        val totalRotate = (exifDegrees + extraRotate) % 360f
        if (totalRotate != 0f) {
          val matrix = Matrix().apply { postRotate(totalRotate) }
          val rotated = Bitmap.createBitmap(working, 0, 0, working.width, working.height, matrix, true)
          if (rotated != working) working.recycle()
          working = rotated
        }

        // Optional crop rect in current oriented coordinates
        if (options != null && options.hasKey("crop") && !options.isNull("crop")) {
          val crop = options.getMap("crop")
          if (crop != null) {
            val cx = crop.getInt("x").coerceIn(0, working.width - 1)
            val cy = crop.getInt("y").coerceIn(0, working.height - 1)
            val cw = crop.getInt("width").coerceIn(1, working.width - cx)
            val ch = crop.getInt("height").coerceIn(1, working.height - cy)
            val cropped = Bitmap.createBitmap(working, cx, cy, cw, ch)
            if (cropped != working) working.recycle()
            working = cropped
          }
        }

        // Smart resize preserving aspect ratio
        val currMax = max(working.width, working.height)
        if (currMax > maxDimension) {
          val scale = maxDimension.toFloat() / currMax.toFloat()
          val targetW = max(1, (working.width * scale).roundToInt())
          val targetH = max(1, (working.height * scale).roundToInt())
          val resized = Bitmap.createScaledBitmap(working, targetW, targetH, true)
          if (resized != working) working.recycle()
          working = resized
        }

        // Apply contrast + brightness (+ optional grayscale) via ColorMatrix
        output = Bitmap.createBitmap(working.width, working.height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(output)
        val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)

        val colorMatrix = ColorMatrix()
        if (grayscale) {
          colorMatrix.setSaturation(0f)
        }

        val translate = brightness + (-0.5f * contrast + 0.5f) * 255f
        val cbMatrix = ColorMatrix(
          floatArrayOf(
            contrast, 0f, 0f, 0f, translate,
            0f, contrast, 0f, 0f, translate,
            0f, 0f, contrast, 0f, translate,
            0f, 0f, 0f, 1f, 0f
          )
        )
        colorMatrix.postConcat(cbMatrix)
        paint.colorFilter = ColorMatrixColorFilter(colorMatrix)
        canvas.drawBitmap(working, 0f, 0f, paint)

        val outFile = File(reactContext.cacheDir, "ocr_enhanced_${System.currentTimeMillis()}.jpg")
        FileOutputStream(outFile).use { fos ->
          output.compress(Bitmap.CompressFormat.JPEG, 92, fos)
        }

        val res = Arguments.createMap().apply {
          putString("uri", Uri.fromFile(outFile).toString())
          putInt("width", output.width)
          putInt("height", output.height)
          putDouble("fileSizeBytes", outFile.length().toDouble())
        }
        promise.resolve(res)
      } catch (e: OutOfMemoryError) {
        promise.reject("OUT_OF_MEMORY", "Receipt image is too large to process in memory. Try a smaller photo.", e)
      } catch (e: Exception) {
        promise.reject("ENHANCE_ERROR", e.message ?: "Failed to prepare receipt image.", e)
      } finally {
        working?.recycle()
        output?.recycle()
      }
    }
  }

  @ReactMethod
  fun recognizeText(imageUri: String, promise: Promise) {
    executor.execute {
      val startedAt = System.currentTimeMillis()
      try {
        val uri = parseUri(imageUri)
        val inputImage = InputImage.fromFilePath(reactContext, uri)
        val imgW = inputImage.width
        val imgH = inputImage.height

        val visionText = Tasks.await(textRecognizer.process(inputImage))
        val durationMs = System.currentTimeMillis() - startedAt

        val blocksArray = serializeVisionText(visionText, 0)
        val res = Arguments.createMap().apply {
          putString("rawText", visionText.text ?: "")
          putArray("blocks", blocksArray)
          putInt("imageWidth", imgW)
          putInt("imageHeight", imgH)
          putDouble("processingTimeMs", durationMs.toDouble())
          putInt("pageCount", 1)
          putString("engine", "MLKIT_ON_DEVICE")
        }
        promise.resolve(res)
      } catch (e: Exception) {
        promise.reject(
          "OCR_FAILED",
          e.message ?: "On-device ML Kit text recognition failed on this image.",
          e
        )
      }
    }
  }

  @ReactMethod
  fun extractPdfText(pdfUri: String, promise: Promise) {
    executor.execute {
      val startedAt = System.currentTimeMillis()
      var tempFile: File? = null
      var pfd: ParcelFileDescriptor? = null
      var renderer: PdfRenderer? = null
      try {
        val uri = parseUri(pdfUri)
        val localFile = if (uri.scheme == "file" && uri.path != null && File(uri.path!!).exists()) {
          File(uri.path!!)
        } else {
          val copy = File(reactContext.cacheDir, "ocr_pdf_tmp_${System.currentTimeMillis()}.pdf")
          openInputStream(uri)?.use { input ->
            FileOutputStream(copy).use { output ->
              input.copyTo(output)
            }
          } ?: run {
            promise.reject("PDF_OPEN_ERROR", "Unable to open PDF receipt file.")
            return@execute
          }
          tempFile = copy
          copy
        }

        pfd = ParcelFileDescriptor.open(localFile, ParcelFileDescriptor.MODE_READ_ONLY)
        renderer = PdfRenderer(pfd)

        val totalPages = renderer.pageCount
        if (totalPages <= 0) {
          promise.reject("PDF_EMPTY", "Selected PDF file has no readable pages.")
          return@execute
        }

        val pagesToScan = min(totalPages, MAX_PDF_PAGES)
        val allTextBuilder = StringBuilder()
        val combinedBlocks = Arguments.createArray()
        var yOffset = 0
        var maxWidth = 0

        for (pageIndex in 0 until pagesToScan) {
          val page = renderer.openPage(pageIndex)
          val targetWidth = 1800
          val scale = targetWidth.toFloat() / max(1, page.width).toFloat()
          val bitmapW = max(1, (page.width * scale).roundToInt())
          val bitmapH = max(1, (page.height * scale).roundToInt())

          val bitmap = Bitmap.createBitmap(bitmapW, bitmapH, Bitmap.Config.ARGB_8888)
          val canvas = Canvas(bitmap)
          canvas.drawColor(Color.WHITE)
          page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
          page.close()

          val inputImage = InputImage.fromBitmap(bitmap, 0)
          val visionText = Tasks.await(textRecognizer.process(inputImage))
          bitmap.recycle()

          if (visionText.text.isNotBlank()) {
            if (allTextBuilder.isNotEmpty()) allTextBuilder.append("\n\n")
            allTextBuilder.append(visionText.text)
          }

          val pageBlocks = serializeVisionText(visionText, yOffset)
          for (i in 0 until pageBlocks.size()) {
            val b = pageBlocks.getMap(i)
            if (b != null) combinedBlocks.pushMap(b)
          }

          yOffset += bitmapH + 40
          maxWidth = max(maxWidth, bitmapW)
        }

        val durationMs = System.currentTimeMillis() - startedAt
        val res = Arguments.createMap().apply {
          putString("rawText", allTextBuilder.toString())
          putArray("blocks", combinedBlocks)
          putInt("imageWidth", maxWidth)
          putInt("imageHeight", max(1, yOffset))
          putDouble("processingTimeMs", durationMs.toDouble())
          putInt("pageCount", pagesToScan)
          putString("engine", "MLKIT_PDF_RENDERER")
        }
        promise.resolve(res)
      } catch (e: SecurityException) {
        promise.reject("PDF_ENCRYPTED", "This PDF appears to be password-protected or inaccessible.", e)
      } catch (e: Exception) {
        promise.reject("PDF_OCR_FAILED", e.message ?: "Failed to extract text from PDF receipt.", e)
      } finally {
        try {
          renderer?.close()
        } catch (_: Exception) {
        }
        try {
          pfd?.close()
        } catch (_: Exception) {
        }
        tempFile?.delete()
      }
    }
  }

  private fun serializeVisionText(visionText: Text, yOffset: Int): WritableArray {
    val blocksArr = Arguments.createArray()
    for (block in visionText.textBlocks) {
      val linesArr = Arguments.createArray()
      for (line in block.lines) {
        val elementsArr = Arguments.createArray()
        for (el in line.elements) {
          val elMap = Arguments.createMap().apply {
            putString("text", el.text)
            val conf = el.confidence.toDouble()
            if (conf >= 0.0 && conf <= 1.0) putDouble("confidence", conf) else putNull("confidence")
            putMap("boundingBox", serializeRect(el.boundingBox, yOffset))
          }
          elementsArr.pushMap(elMap)
        }

        val lineMap = Arguments.createMap().apply {
          putString("text", line.text)
          val conf = line.confidence.toDouble()
          if (conf >= 0.0 && conf <= 1.0) putDouble("confidence", conf) else putNull("confidence")
          putMap("boundingBox", serializeRect(line.boundingBox, yOffset))
          putArray("elements", elementsArr)
        }
        linesArr.pushMap(lineMap)
      }

      val blockMap = Arguments.createMap().apply {
        putString("text", block.text)
        putMap("boundingBox", serializeRect(block.boundingBox, yOffset))
        putArray("lines", linesArr)
      }
      blocksArr.pushMap(blockMap)
    }
    return blocksArr
  }

  private fun serializeRect(rect: Rect?, yOffset: Int): WritableMap? {
    if (rect == null) return null
    return Arguments.createMap().apply {
      putInt("left", rect.left)
      putInt("top", rect.top + yOffset)
      putInt("width", rect.width())
      putInt("height", rect.height())
    }
  }

  private fun parseUri(raw: String): Uri {
    return if (raw.startsWith("file://") || raw.startsWith("content://") || raw.startsWith("http")) {
      Uri.parse(raw)
    } else {
      Uri.fromFile(File(raw))
    }
  }

  private fun openInputStream(uri: Uri): InputStream? {
    return if (uri.scheme == "file" && uri.path != null) {
      File(uri.path!!).inputStream()
    } else {
      reactContext.contentResolver.openInputStream(uri)
    }
  }

  private fun readExifRotation(uri: Uri): Float {
    return try {
      val input = openInputStream(uri) ?: return 0f
      input.use { stream ->
        val exif = ExifInterface(stream)
        when (exif.getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)) {
          ExifInterface.ORIENTATION_ROTATE_90 -> 90f
          ExifInterface.ORIENTATION_ROTATE_180 -> 180f
          ExifInterface.ORIENTATION_ROTATE_270 -> 270f
          else -> 0f
        }
      }
    } catch (_: Exception) {
      0f
    }
  }
}
