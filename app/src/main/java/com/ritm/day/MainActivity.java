package com.ritm.day;
import android.app.*;import android.os.*;import android.content.*;import android.webkit.*;import org.json.*;import java.util.*;
public class MainActivity extends Activity {
 private WebView quickWeb;
 private boolean pageReady=false;
 private String pendingQuick=null;
 private void dispatchQuick(){
  if(!pageReady||quickWeb==null||!hasWindowFocus()||pendingQuick==null)return;
  String target=pendingQuick;pendingQuick=null;
  quickWeb.requestFocus();
  quickWeb.evaluateJavascript("window.openQuickSection&&window.openQuickSection("+JSONObject.quote(target)+")",result->{
   if("true".equals(result))quickWeb.postDelayed(()->{
    if(hasWindowFocus())((android.view.inputmethod.InputMethodManager)getSystemService(INPUT_METHOD_SERVICE)).showSoftInput(quickWeb,android.view.inputmethod.InputMethodManager.SHOW_IMPLICIT);
   },150);
  });
 }
 @Override public void onWindowFocusChanged(boolean focused){super.onWindowFocusChanged(focused);if(focused&&quickWeb!=null)quickWeb.post(()->dispatchQuick());}

 @JavascriptInterface public String readAppData(String key){return getSharedPreferences("ritm_app_data",MODE_PRIVATE).getString(key,null);}
 @JavascriptInterface public boolean writeAppData(String key,String value){return getSharedPreferences("ritm_app_data",MODE_PRIVATE).edit().putString(key,value).commit();}
 @JavascriptInterface public String getQuickEntries(){return QuickCaptureReceiver.read(this).toString();}
 @JavascriptInterface public boolean updateFinancialEntry(String id,String category,double amount,String targetId){return QuickCaptureReceiver.updateFinancial(this,id,category,amount,targetId);}
 @JavascriptInterface public boolean saveFinancialEntry(String type,String category,double amount,String targetId){return QuickCaptureReceiver.saveFinancial(this,type,category,amount,targetId);}
 @JavascriptInterface public String saveQuickEntry(String type,String text){return QuickCaptureReceiver.save(this,type,text);}
 @JavascriptInterface public boolean renameQuickCategory(String type,String before,String after){return QuickCaptureReceiver.renameCategory(this,type,before,after);}
 @JavascriptInterface public void deleteQuickEntry(String id){QuickCaptureReceiver.delete(this,id);}
 @JavascriptInterface public void toggleQuickEntry(String id,boolean done){QuickCaptureReceiver.toggle(this,id,done);}
 @JavascriptInterface public void refreshQuickNotification(){runOnUiThread(()->QuickCaptureReceiver.show(this));}

 @Override public void onRequestPermissionsResult(int requestCode,String[] permissions,int[] grantResults){super.onRequestPermissionsResult(requestCode,permissions,grantResults);if(requestCode==101&&grantResults.length>0&&grantResults[0]==android.content.pm.PackageManager.PERMISSION_GRANTED)QuickCaptureReceiver.show(this);}
 @JavascriptInterface public String getGoals(String day){return GoalReceiver.read(this,day);}
 @JavascriptInterface public void setGoal(String day,String key,boolean value){GoalReceiver.write(this,day,key,value);}
 @JavascriptInterface public void preview(String sound){runOnUiThread(()->{try{int res=Reminder.soundRes(sound);android.media.MediaPlayer m=android.media.MediaPlayer.create(this,res);if(m!=null){m.setOnCompletionListener(p->p.release());m.start();}}catch(Exception ignored){}});}
 @Override public void onCreate(Bundle b){super.onCreate(b);ack(getIntent());WebView w=new WebView(this);w.getSettings().setJavaScriptEnabled(true);w.getSettings().setDomStorageEnabled(true);w.setWebChromeClient(new WebChromeClient());w.addJavascriptInterface(this,"Android");setContentView(w);quickWeb=w;QuickCaptureReceiver.show(this);if(Build.VERSION.SDK_INT>=33&&checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=android.content.pm.PackageManager.PERMISSION_GRANTED){requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},101);}w.setWebViewClient(new WebViewClient(){@Override public void onPageFinished(WebView view,String url){pageReady=true;dispatchQuick();}});w.loadUrl("file:///android_asset/index.html");getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);}
 @Override protected void onResume(){super.onResume();QuickCaptureReceiver.show(this);}
 @Override protected void onNewIntent(Intent i){super.onNewIntent(i);setIntent(i);ack(i);}
 private void ack(Intent i){if(i!=null){String target=i.getStringExtra("quickSection");if("expense".equals(target)||"buy".equals(target))pendingQuick=target;else if(i.getBooleanExtra("quickOpen",false))pendingQuick="general";dispatchQuick();}if(i!=null&&i.hasExtra("ack")){Intent stop=new Intent(this,RingingService.class).setAction("stop").putExtra("token",i.getLongExtra("ack",-1));startService(stop);}}
 @JavascriptInterface public void schedule(String json){runOnUiThread(()->{try{AlarmManager a=(AlarmManager)getSystemService(ALARM_SERVICE);android.content.SharedPreferences p=getSharedPreferences("alarms",0);int old=p.getInt("count",0);for(int i=0;i<old;i++)a.cancel(PendingIntent.getBroadcast(this,i,new Intent(this,Reminder.class),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE));JSONArray arr=new JSONArray(json);for(int i=0;i<arr.length();i++){JSONObject e=arr.getJSONObject(i);Calendar c=Calendar.getInstance();c.set(Calendar.HOUR_OF_DAY,0);c.set(Calendar.MINUTE,0);c.set(Calendar.SECOND,0);c.set(Calendar.MILLISECOND,0);c.add(Calendar.MINUTE,e.getInt("start"));if(c.getTimeInMillis()<=System.currentTimeMillis())c.add(Calendar.DAY_OF_YEAR,1);Intent in=new Intent(this,Reminder.class).putExtra("name",e.getString("name")).putExtra("sound",e.optString("sound","default")).putExtra("phase",e.optString("phase","start")).putExtra("repeat",e.optBoolean("repeat",false)).putExtra("goal",e.optBoolean("goal",false)).putExtra("goalKey",e.optString("goalKey","")).putExtra("request",i);PendingIntent pi=PendingIntent.getBroadcast(this,i,in,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);if(Build.VERSION.SDK_INT<31||a.canScheduleExactAlarms())a.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,c.getTimeInMillis(),pi);else a.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,c.getTimeInMillis(),pi);}p.edit().putInt("count",arr.length()).apply();}catch(Exception ignored){}});}
}
