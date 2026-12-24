package io.github.bispalov.seecolor;

import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Власний модуль застосунку: версія, збереження в «Галерею», оновлення (див. SeeColorNativePlugin)
        registerPlugin(SeeColorNativePlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Кнопка/жест «Назад» Android — як «Назад» у браузері: закриває вікно, рамку, повертає на попередній екран.
        // На головному екрані — згорнути застосунок, як раніше.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                // Рішення приймає сам застосунок (appBack у index.html): він знає, чи відкрите вікно, рамка або інший екран
                WebView wv = getBridge() != null ? getBridge().getWebView() : null;
                if (wv == null) { moveTaskToBack(true); return; }
                wv.evaluateJavascript("(window.appBack&&appBack())?'1':'0'", v -> {
                    if (!"\"1\"".equals(v)) moveTaskToBack(true);
                });
            }
        });
    }
}
