import fs from 'node:fs';

const mfPath = 'android/app/src/main/AndroidManifest.xml';
let mf = fs.readFileSync(mfPath, 'utf8');
let mfChanged = false;
if (!mf.includes('android.permission.CAMERA')) {
  mf = mf.replace(
    '<application',
    '    <uses-permission android:name="android.permission.CAMERA" />\n' +
      '    <uses-feature android:name="android.hardware.camera" android:required="false" />\n\n' +
      '    <application'
  );
  mfChanged = true;
}
if (!mf.includes('android.permission.WRITE_EXTERNAL_STORAGE')) {
  mf = mf.replace(
    '<application',
    '    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="28" />\n\n' +
      '    <application'
  );
  mfChanged = true;
}
if (mfChanged) {
  fs.writeFileSync(mfPath, mf, 'utf8');
}

const grPath = 'android/app/build.gradle';
let gr = fs.readFileSync(grPath, 'utf8');
gr = gr.replace(/versionCode\s+\d+/, 'versionCode 13');
gr = gr.replace(/versionName\s+"[^"]+"/, 'versionName "1.3"');
fs.writeFileSync(grPath, gr, 'utf8');

const mainActivityPath = 'android/app/src/main/java/com/snapchi/app/MainActivity.java';
const javaSrc = `package com.snapchi.app;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.pm.PackageManager;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

public class MainActivity extends BridgeActivity {
    private static final int CAMERA_REQ_CODE = 1001;
    private PermissionRequest pendingWebPermission;

    private final class SnapChiMediaBridge {
        @JavascriptInterface
        public String saveImageToGallery(String base64Data, String rawFileName) {
            try {
                String safeName = (rawFileName == null || rawFileName.trim().isEmpty())
                        ? "snapchi.jpg"
                        : rawFileName.replaceAll("[^a-zA-Z0-9._-]", "_");
                if (!safeName.toLowerCase().endsWith(".jpg") && !safeName.toLowerCase().endsWith(".jpeg")) {
                    safeName = safeName + ".jpg";
                }
                byte[] bytes = Base64.decode(base64Data, Base64.DEFAULT);

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentResolver resolver = getContentResolver();
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Images.Media.DISPLAY_NAME, safeName);
                    values.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
                    values.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/SnapChi");
                    values.put(MediaStore.Images.Media.IS_PENDING, 1);

                    Uri uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
                    if (uri == null) {
                        return "ERR:INSERT_FAILED";
                    }
                    try (OutputStream out = resolver.openOutputStream(uri)) {
                        if (out == null) {
                            resolver.delete(uri, null, null);
                            return "ERR:STREAM_NULL";
                        }
                        out.write(bytes);
                        out.flush();
                    } catch (Exception writeErr) {
                        resolver.delete(uri, null, null);
                        return "ERR:" + writeErr.getMessage();
                    }

                    ContentValues doneValues = new ContentValues();
                    doneValues.put(MediaStore.Images.Media.IS_PENDING, 0);
                    resolver.update(uri, doneValues, null, null);
                    return "OK:Pictures/SnapChi/" + safeName;
                } else {
                    File picturesDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES);
                    File albumDir = new File(picturesDir, "SnapChi");
                    if (!albumDir.exists() && !albumDir.mkdirs()) {
                        return "ERR:MKDIR_FAILED";
                    }
                    File outFile = new File(albumDir, safeName);
                    try (FileOutputStream fos = new FileOutputStream(outFile)) {
                        fos.write(bytes);
                        fos.flush();
                    }
                    MediaScannerConnection.scanFile(
                            MainActivity.this,
                            new String[]{outFile.getAbsolutePath()},
                            new String[]{"image/jpeg"},
                            null
                    );
                    return "OK:Pictures/SnapChi/" + safeName;
                }
            } catch (Exception ex) {
                return "ERR:" + ex.getMessage();
            }
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().addJavascriptInterface(new SnapChiMediaBridge(), "SnapChiMedia");
            this.bridge.getWebView().setWebChromeClient(new BridgeWebChromeClient(this.bridge) {
                @Override
                public void onPermissionRequest(final PermissionRequest request) {
                    runOnUiThread(() -> {
                        if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.CAMERA)
                                == PackageManager.PERMISSION_GRANTED) {
                            request.grant(request.getResources());
                        } else {
                            pendingWebPermission = request;
                            ActivityCompat.requestPermissions(
                                    MainActivity.this,
                                    new String[]{Manifest.permission.CAMERA},
                                    CAMERA_REQ_CODE
                            );
                        }
                    });
                }
            });
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == CAMERA_REQ_CODE && pendingWebPermission != null) {
            if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                pendingWebPermission.grant(pendingWebPermission.getResources());
            } else {
                pendingWebPermission.deny();
            }
            pendingWebPermission = null;
        }
    }
}
`;
fs.writeFileSync(mainActivityPath, javaSrc, 'utf8');
console.log('Patched AndroidManifest, build.gradle (v1.3), MainActivity camera & Gallery (Pictures/SnapChi) bridge.');
