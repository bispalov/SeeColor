package io.github.bispalov.seecolor;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Власний модуль застосунку: версія, збереження в «Галерею», оновлення (див. SeeColorNativePlugin)
        registerPlugin(SeeColorNativePlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
