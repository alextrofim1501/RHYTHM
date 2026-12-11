package com.ritm.day;

import android.app.Activity;
import android.app.AlertDialog;
import android.os.Bundle;
import android.os.Build;
import android.os.UserManager;
import android.content.Context;
import android.text.InputType;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.Toast;

public class QuickInputActivity extends Activity {
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        if (Build.VERSION.SDK_INT >= 24 && !((UserManager)getSystemService(Context.USER_SERVICE)).isUserUnlocked()) { finish(); return; }
        if (Build.VERSION.SDK_INT >= 27) setShowWhenLocked(true);
        else getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED);
        String type = "expense".equals(getIntent().getStringExtra("type")) ? "expense" : "buy";
        boolean expense = "expense".equals(type);
        EditText field = new EditText(this);
        field.setSingleLine(true);
        field.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        field.setImeOptions(EditorInfo.IME_ACTION_DONE);
        field.setHint(expense ? "Продукты 1250" : "Хлеб, молоко");
        FrameLayout holder = new FrameLayout(this);
        int pad = (int)(24 * getResources().getDisplayMetrics().density);
        holder.setPadding(pad,0,pad,0);
        holder.addView(field,new FrameLayout.LayoutParams(-1,-2));
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle(expense ? "Расход" : "Нужно купить").setView(holder).setNegativeButton("Отмена",null).setPositiveButton("Сохранить",null).create();
        Runnable save = () -> {
            String value = field.getText().toString().trim();
            if (value.isEmpty()) { field.setError("Введите запись"); return; }
            String result = QuickCaptureReceiver.save(this,type,value);
            Toast.makeText(this,result,Toast.LENGTH_SHORT).show();
            QuickCaptureReceiver.show(this);
            dialog.dismiss();
        };
        dialog.setOnDismissListener(d -> finish());
        dialog.setOnShowListener(d -> {
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> save.run());
            field.requestFocus();
        });
        field.setOnEditorActionListener((v,action,event) -> { if (action == EditorInfo.IME_ACTION_DONE) {save.run();return true;} return false; });
        if (dialog.getWindow()!=null) {
            dialog.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED);
            dialog.getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_VISIBLE | WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        }
        dialog.show();
    }
}
