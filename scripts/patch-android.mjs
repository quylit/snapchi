import fs from 'node:fs';

const mfPath = 'android/app/src/main/AndroidManifest.xml';
let mf = fs.readFileSync(mfPath, 'utf8');
if (!mf.includes('android.permission.CAMERA')) {
  mf = mf.replace(
    '<application',
    '    <uses-permission android:name="android.permission.CAMERA" />\n' +
      '    <uses-feature android:name="android.hardware.camera" android:required="false" />\n\n' +
      '    <application'
  );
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
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.webkit.PermissionRequest;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;

public class MainActivity extends BridgeActivity {
    private static final int CAMERA_REQ_CODE = 1001;
    private PermissionRequest pendingWebPermission;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (this.bridge != null && this.bridge.getWebView() != null) {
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
console.log('Patched AndroidManifest, build.gradle (v1.3), and MainActivity camera permission.');
