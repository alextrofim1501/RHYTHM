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

 private static final int EXPORT_REQUEST=3701, IMPORT_REQUEST=3801, MARKET_REQUEST=3802;
 @JavascriptInterface public void chooseImportFile(){runOnUiThread(()->{
  try{Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");startActivityForResult(i,IMPORT_REQUEST);}
  catch(Exception e){android.widget.Toast.makeText(this,"Не удалось открыть выбор файла",android.widget.Toast.LENGTH_LONG).show();}
 });}
 @JavascriptInterface public void chooseMarketplaceFile(){runOnUiThread(()->{
  try{Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");startActivityForResult(i,MARKET_REQUEST);}
  catch(Exception e){android.widget.Toast.makeText(this,"Не удалось открыть выбор файла",android.widget.Toast.LENGTH_LONG).show();}
 });}
 private void readImport(Intent data,boolean market){
  if(data==null||data.getData()==null)return;
  final android.net.Uri uri=data.getData();
  new Thread(()->{
   try(java.io.InputStream in=getContentResolver().openInputStream(uri);java.io.ByteArrayOutputStream out=new java.io.ByteArrayOutputStream()){
    if(in==null)throw new java.io.IOException("No input stream");
    byte[] buf=new byte[8192];int n;while((n=in.read(buf))!=-1){if(out.size()+n>(market?2:16)*1024*1024)throw new java.io.IOException("File too large");out.write(buf,0,n);}
    byte[] bytes=out.toByteArray();
    String raw=new String(bytes,java.nio.charset.StandardCharsets.UTF_8);
    if(market&&bytes.length>=2&&((bytes[0]==-1&&bytes[1]==-2)||(bytes[0]==-2&&bytes[1]==-1)))raw=new String(bytes,java.nio.charset.StandardCharsets.UTF_16);
    else if(market&&raw.indexOf('\uFFFD')>=0)raw=new String(bytes,java.nio.charset.Charset.forName("windows-1251"));
    if(raw.startsWith("\uFEFF"))raw=raw.substring(1);
    final String js=(market?"window.receiveMarketplace&&window.receiveMarketplace(":"window.receiveImport(")+JSONObject.quote(raw)+")";
    runOnUiThread(()->{if(!isFinishing()&&quickWeb!=null)quickWeb.evaluateJavascript(js,null);});
   }catch(Exception e){runOnUiThread(()->android.widget.Toast.makeText(this,market?"Не удалось прочитать файл покупок (до 2 МБ)":"Не удалось прочитать файл (до 16 МБ)",android.widget.Toast.LENGTH_LONG).show());}
  }).start();
 }
 private boolean replaceStrings(SharedPreferences prefs,JSONObject values)throws JSONException{
  SharedPreferences.Editor edit=prefs.edit().clear();Iterator<String> keys=values.keys();while(keys.hasNext()){String k=keys.next();Object v=values.get(k);if(!(v instanceof String))throw new JSONException("Invalid preference");edit.putString(k,(String)v);}return edit.commit();
 }
 @JavascriptInterface public synchronized boolean restoreAppData(String payload){
  String[] names={"ritm_app_data","quick_capture","daily_goals"};String[] keys={"app","quick","goals"};
  JSONObject[] previous=new JSONObject[names.length],next=new JSONObject[names.length];
  try{
   JSONObject data=new JSONObject(payload);
   for(int i=0;i<names.length;i++){previous[i]=new JSONObject(getSharedPreferences(names[i],MODE_PRIVATE).getAll());next[i]=data.getJSONObject(keys[i]);Iterator<String> it=next[i].keys();while(it.hasNext())if(!(next[i].get(it.next()) instanceof String))return false;}
   for(int i=0;i<names.length;i++)if(!replaceStrings(getSharedPreferences(names[i],MODE_PRIVATE),next[i]))throw new java.io.IOException("Commit failed");
   ActivityTimerReceiver.restore(this);
   // Keep the old alarm count: schedule() on page reload cancels old alarms before recreating them.
   return true;
  }catch(Exception e){for(int i=0;i<names.length;i++)if(previous[i]!=null)try{replaceStrings(getSharedPreferences(names[i],MODE_PRIVATE),previous[i]);}catch(Exception ignored){}return false;}
 }

 private String pendingExport;
 @JavascriptInterface public void exportAppData(String webSnapshot){runOnUiThread(()->{
  if(pendingExport!=null)return;
  try{
   JSONObject backup=new JSONObject(webSnapshot);
   JSONObject prefs=new JSONObject();
   for(String name:new String[]{"ritm_app_data","quick_capture","daily_goals","alarms"}){
    prefs.put(name,new JSONObject(getSharedPreferences(name,MODE_PRIVATE).getAll()));
   }
   backup.put("androidPreferences",prefs);
   pendingExport=backup.toString(2);
   Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json");
   intent.putExtra(Intent.EXTRA_TITLE,"ritm-backup-"+GoalReceiver.day()+".json");
   startActivityForResult(intent,EXPORT_REQUEST);
  }catch(Exception e){pendingExport=null;android.widget.Toast.makeText(this,"Не удалось подготовить экспорт",android.widget.Toast.LENGTH_LONG).show();}
 });}
 @Override protected void onActivityResult(int request,int result,Intent data){
  super.onActivityResult(request,result,data);
  if(request==IMPORT_REQUEST||request==MARKET_REQUEST){if(result==RESULT_OK)readImport(data,request==MARKET_REQUEST);return;}
  if(request!=EXPORT_REQUEST)return;
  String snapshot=pendingExport;pendingExport=null;
  if(result!=RESULT_OK)return;
  if(snapshot==null||data==null||data.getData()==null){android.widget.Toast.makeText(this,"Повтори экспорт: данные не сохранены",android.widget.Toast.LENGTH_LONG).show();return;}
  try(java.io.OutputStream out=getContentResolver().openOutputStream(data.getData(),"wt")){
   if(out==null)throw new java.io.IOException("No output stream");
   out.write(snapshot.getBytes(java.nio.charset.StandardCharsets.UTF_8));out.flush();
  }catch(Exception e){android.widget.Toast.makeText(this,"Не удалось сохранить файл",android.widget.Toast.LENGTH_LONG).show();return;}
  android.widget.Toast.makeText(this,"Все данные экспортированы",android.widget.Toast.LENGTH_LONG).show();
 }
 @JavascriptInterface public boolean saveLifeSnapshot(String body,String mirror,long expected){
  SharedPreferences prefs=getSharedPreferences("ritm_app_data",MODE_PRIVATE);
  synchronized(QuickCaptureReceiver.class){
   try{
    JSONObject snapshot=new JSONObject(body),history=new JSONObject(mirror);
    if(snapshot.getLong("urgeRevision")!=history.getLong("urgeRevision")||
       !snapshot.getJSONArray("urgeObservations").toString().equals(history.getJSONArray("urgeObservations").toString()))return false;
    for(String key:new String[]{"ritm_life_v1","ritm_urge_history_v1"}){
     String old=prefs.getString(key,null);
     if(old!=null&&new JSONObject(old).optLong("urgeRevision",0)>expected)return false;
    }
    return prefs.edit().putString("ritm_life_v1",body).putString("ritm_urge_history_v1",mirror).commit();
   }catch(Exception e){return false;}
  }
 }
 @JavascriptInterface public String readAppData(String key){return getSharedPreferences("ritm_app_data",MODE_PRIVATE).getString(key,null);}
 @JavascriptInterface public boolean writeAppData(String key,String value){boolean saved=getSharedPreferences("ritm_app_data",MODE_PRIVATE).edit().putString(key,value).commit();if(saved&&WeekendQuiet.KEY.equals(key)&&WeekendQuiet.active(MainActivity.this))MainActivity.this.stopService(new Intent(MainActivity.this,RingingService.class));return saved;}
 @JavascriptInterface public int appendMarketplace(String payload){return QuickCaptureReceiver.appendMarketplace(this,payload);}
 @JavascriptInterface public int undoMarketplace(String batch){return QuickCaptureReceiver.undoMarketplace(this,batch);}
 @JavascriptInterface public String getQuickEntries(){return QuickCaptureReceiver.read(this).toString();}
 @JavascriptInterface public boolean updateFinancialEntry(String id,String category,double amount,String targetId,String comment,String expression){return QuickCaptureReceiver.updateFinancial(this,id,category,amount,targetId,comment,expression);}
 @JavascriptInterface public boolean saveFinancialEntry(String type,String category,double amount,String targetId,String comment,String expression){return QuickCaptureReceiver.saveFinancial(this,type,category,amount,targetId,comment,expression);}
 @JavascriptInterface public String saveQuickEntry(String type,String text){return QuickCaptureReceiver.save(this,type,text);}
 @JavascriptInterface public boolean renameQuickCategory(String type,String before,String after){return QuickCaptureReceiver.renameCategory(this,type,before,after);}
 @JavascriptInterface public void deleteQuickEntry(String id){QuickCaptureReceiver.delete(this,id);}
 @JavascriptInterface public void toggleQuickEntry(String id,boolean done){QuickCaptureReceiver.toggle(this,id,done);}
 @JavascriptInterface public void refreshQuickNotification(){runOnUiThread(()->QuickCaptureReceiver.show(this));}

 @Override public void onRequestPermissionsResult(int requestCode,String[] permissions,int[] grantResults){super.onRequestPermissionsResult(requestCode,permissions,grantResults);if(requestCode==101&&grantResults.length>0&&grantResults[0]==android.content.pm.PackageManager.PERMISSION_GRANTED)QuickCaptureReceiver.show(this);}
 @JavascriptInterface public String activityTimerAccess(String sound){
  return ActivityTimerReceiver.access(this,sound);
 }
 @JavascriptInterface public void openActivityTimerSettings(String sound){
  runOnUiThread(()->{
   String reason=ActivityTimerReceiver.access(this,sound);
   if(reason.isEmpty())return;
   android.net.Uri pkg=android.net.Uri.parse("package:"+getPackageName());
   Intent i;
   if("exact".equals(reason)&&Build.VERSION.SDK_INT>=31)
    i=new Intent(android.provider.Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,pkg);
   else {
    i=new Intent("channel".equals(reason)?android.provider.Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS:android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS);
    i.putExtra(android.provider.Settings.EXTRA_APP_PACKAGE,getPackageName());
    i.putExtra(android.provider.Settings.EXTRA_CHANNEL_ID,ActivityTimerReceiver.channelId(sound));
   }
   try{startActivity(i);}catch(RuntimeException e){
    try{startActivity(new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,pkg));}
    catch(RuntimeException ignored){android.widget.Toast.makeText(this,"Открой настройки приложения вручную",android.widget.Toast.LENGTH_LONG).show();}
   }
  });
 }
 @JavascriptInterface public boolean startActivityTimer(String raw){return ActivityTimerReceiver.start(this,raw);}
 @JavascriptInterface public String getActivityTimer(){return ActivityTimerReceiver.read(this);}
 @JavascriptInterface public void cancelActivityTimer(String token){ActivityTimerReceiver.cancel(this,token);}
 @JavascriptInterface public boolean repeatGoal(String day,String key){return GoalReceiver.repeat(this,day,key);}
 @JavascriptInterface public String getGoals(String day){return GoalReceiver.read(this,day);}
 @JavascriptInterface public boolean correctTodayGoal(String day,String key,boolean value){
  return GoalReceiver.day().equals(day)&&GoalReceiver.write(this,day,key,value);
 }
 @JavascriptInterface public void setGoal(String day,String key,boolean value){GoalReceiver.write(this,day,key,value);}
 @JavascriptInterface public void preview(String sound){runOnUiThread(()->{try{int res=Reminder.soundRes(sound);android.media.MediaPlayer m=android.media.MediaPlayer.create(this,res);if(m!=null){m.setOnCompletionListener(p->p.release());m.start();}}catch(Exception ignored){}});}
 @Override public void onCreate(Bundle b){super.onCreate(b);ActivityTimerReceiver.restore(this);ack(getIntent());WebView w=new WebView(this);w.getSettings().setJavaScriptEnabled(true);w.getSettings().setDomStorageEnabled(true);w.setWebChromeClient(new WebChromeClient());w.addJavascriptInterface(this,"Android");setContentView(w);quickWeb=w;QuickCaptureReceiver.show(this);if(Build.VERSION.SDK_INT>=33&&checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=android.content.pm.PackageManager.PERMISSION_GRANTED){requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},101);}w.setWebViewClient(new WebViewClient(){@Override public void onPageFinished(WebView view,String url){pageReady=true;dispatchQuick();}});w.loadUrl("file:///android_asset/index.html");getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);}
 @Override protected void onResume(){super.onResume();QuickCaptureReceiver.show(this);}
 @Override protected void onNewIntent(Intent i){super.onNewIntent(i);setIntent(i);ack(i);}
 private void ack(Intent i){if(i!=null){String target=i.getStringExtra("quickSection");if("expense".equals(target)||"buy".equals(target))pendingQuick=target;else if(i.getBooleanExtra("quickOpen",false))pendingQuick="general";dispatchQuick();}if(i!=null&&i.hasExtra("ack")){Intent stop=new Intent(this,RingingService.class).setAction("stop").putExtra("token",i.getLongExtra("ack",-1));startService(stop);}}
 @JavascriptInterface public void schedule(String json){runOnUiThread(()->{try{AlarmManager a=(AlarmManager)getSystemService(ALARM_SERVICE);android.content.SharedPreferences p=getSharedPreferences("alarms",0);int old=p.getInt("count",0);for(int i=0;i<old;i++)a.cancel(PendingIntent.getBroadcast(this,i,new Intent(this,Reminder.class),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE));JSONArray arr=new JSONArray(json);for(int i=0;i<arr.length();i++){JSONObject e=arr.getJSONObject(i);Calendar c=Calendar.getInstance();c.set(Calendar.HOUR_OF_DAY,0);c.set(Calendar.MINUTE,0);c.set(Calendar.SECOND,0);c.set(Calendar.MILLISECOND,0);c.add(Calendar.MINUTE,e.getInt("start"));if(c.getTimeInMillis()<=System.currentTimeMillis())c.add(Calendar.DAY_OF_YEAR,1);Intent in=new Intent(this,Reminder.class).putExtra("name",e.getString("name")).putExtra("sound",e.optString("sound","default")).putExtra("phase",e.optString("phase","start")).putExtra("repeat",e.optBoolean("repeat",false)).putExtra("goal",e.optBoolean("goal",false)).putExtra("goalKey",e.optString("goalKey","")).putExtra("request",i);PendingIntent pi=PendingIntent.getBroadcast(this,i,in,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);if(Build.VERSION.SDK_INT<31||a.canScheduleExactAlarms())a.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,c.getTimeInMillis(),pi);else a.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,c.getTimeInMillis(),pi);}p.edit().putInt("count",arr.length()).apply();}catch(Exception ignored){}});}
}
