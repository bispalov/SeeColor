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
        // Кнопка/жест «Назад» Android — як «Назад» у браузері: закриває вікно, рамку, повертає на попередній екран
        // (застосунок веде свою історію). На головному екрані — згорнути застосунок, як раніше.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView wv = getBridge() != null ? getBridge().getWebView() : null;
                if (wv != null && wv.canGoBack()) wv.goBack();
                else moveTaskToBack(true);
            }
        });
    }
}
