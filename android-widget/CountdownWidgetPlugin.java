package com.zhduparnya.app;

import android.content.Context;
import android.content.SharedPreferences;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "CountdownWidget")
public class CountdownWidgetPlugin extends Plugin {
    @PluginMethod
    public void update(PluginCall call) {
        String start = call.getString("start");
        String end = call.getString("end");
        String name = call.getString("name");
        String who = call.getString("who");
        String adjective = call.getString("adjective");

        Context context = getContext();
        SharedPreferences preferences = context.getSharedPreferences(
            "countdown_widget", Context.MODE_PRIVATE
        );
        preferences.edit()
            .putString("name", name == null ? "Жду парня" : name)
            .putString("start", start == null ? "" : start)
            .putString("end", end == null ? "" : end)
            .putString("who", who == null ? "парень" : who)
            .putString("adjective", adjective == null ? "" : adjective)
            .apply();

        CountdownWidgetProvider.updateAll(context);
        call.resolve();
    }
}
