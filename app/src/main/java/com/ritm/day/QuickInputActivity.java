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
        String symbol=getIntent().getStringExtra("symbol");
        if(symbol!=null){
            if(!("com.ritm.day.MARK_"+symbol).equals(getIntent().getAction())){finish();return;}
            showMark(symbol,state);
            return;
        }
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

    private String markResult;
    private final Runnable closeMark=()->finish();

    private void showMark(String symbol,Bundle state){
        // A configuration change must only redraw the result, never repeat the tap.
        if(state!=null)markResult=state.getString("markResult");
        else{
            try{markResult=QuickCaptureReceiver.mark(this,symbol);}
            catch(org.json.JSONException|RuntimeException e){
                android.util.Log.w("Ritm","Quick goal failed",e);
                markResult="Открой «Ритм дня» и проверь настройки занятия";
            }
            QuickCaptureReceiver.show(this);
        }
        if(markResult==null){finish();return;}
        boolean ok=markResult.startsWith("✓");
        android.widget.TextView result=new android.widget.TextView(this);
        int pad=Math.round(20*getResources().getDisplayMetrics().density);
        result.setPadding(pad,pad,pad,pad);
        result.setGravity(android.view.Gravity.CENTER);
        result.setTextSize(ok?22:16);
        result.setTextColor(ok?0xff096643:0xff243348);
        result.setText(markResult);
        result.setOnClickListener(v->finish());
        setContentView(result);
        setFinishOnTouchOutside(true);
        result.postDelayed(closeMark,ok?1100:3000);
    }
    @Override protected void onSaveInstanceState(Bundle state){
        super.onSaveInstanceState(state);
        if(markResult!=null)state.putString("markResult",markResult);
    }
    @Override protected void onDestroy(){
        getWindow().getDecorView().removeCallbacks(closeMark);
        super.onDestroy();
    }
}
