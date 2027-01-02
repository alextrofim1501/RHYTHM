package com.ritm.day;

import android.app.*;
import android.content.*;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import org.json.*;

public class ActivityTimerReceiver extends BroadcastReceiver {
 static final String KEY="ritmActivityTimer";
 private static final int NOTIFICATION=48001;

 static SharedPreferences prefs(Context c){return c.getSharedPreferences("ritm_app_data",0);}
 private static JSONObject current(Context c){
  try{return new JSONObject(prefs(c).getString(KEY,"null"));}
  catch(JSONException e){return null;}
 }
 private static PendingIntent intent(Context c,String token){
  return PendingIntent.getBroadcast(c,0,new Intent(c,ActivityTimerReceiver.class)
   .setData(Uri.parse("ritm://activitytimer/"+token)).putExtra("token",token),
   PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
 }
 private static PendingIntent open(Context c){
  Intent i=new Intent(c,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
  return PendingIntent.getActivity(c,NOTIFICATION,i,PendingIntent.FLAG_IMMUTABLE);
 }
 static String channelId(String sound){return "activity_timer_v53_"+sound;}
 private static NotificationChannel channel(Context c,String sound){
  NotificationManager manager=c.getSystemService(NotificationManager.class);
  String id=channelId(sound);
  NotificationChannel existing=manager.getNotificationChannel(id);
  if(existing!=null)return existing;
  String name=c.getResources().getResourceEntryName(Reminder.soundRes(sound));
  NotificationChannel created=new NotificationChannel(id,"Окончание занятия",NotificationManager.IMPORTANCE_HIGH);
  created.setSound(Uri.parse("android.resource://"+c.getPackageName()+"/raw/"+name),
    new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM)
     .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
  manager.createNotificationChannel(created);
  return manager.getNotificationChannel(id);
 }
 static String access(Context c,String sound){
  if(Build.VERSION.SDK_INT>=31&&!c.getSystemService(AlarmManager.class).canScheduleExactAlarms())return "exact";
  if(!c.getSystemService(NotificationManager.class).areNotificationsEnabled())return "notifications";
  NotificationChannel ch=channel(c,sound);
  return ch==null||ch.getImportance()<NotificationManager.IMPORTANCE_DEFAULT||ch.getSound()==null?"channel":"";
 }
 // Only an explicitly started countdown uses the system alarm clock. Daily reminders
 // keep their own schedule and cannot consume the timer's while-idle quota.
 private static void schedule(Context c,JSONObject r)throws JSONException{
  AlarmManager a=c.getSystemService(AlarmManager.class);
  if(Build.VERSION.SDK_INT>=31&&!a.canScheduleExactAlarms())throw new SecurityException("Exact alarms disabled");
  a.setAlarmClock(new AlarmManager.AlarmClockInfo(r.getLong("until"),open(c)),intent(c,r.getString("token")));
 }
 static synchronized boolean start(Context c,String raw){
  try{
   JSONObject r=new JSONObject(raw);
   if(!"null".equals(read(c))||r.getLong("until")<=System.currentTimeMillis()
     ||!access(c,r.optString("sound","default")).isEmpty())return false;
   if(!prefs(c).edit().putString(KEY,raw).commit())return false;
   try{schedule(c,r);}catch(Exception e){prefs(c).edit().putString(KEY,"null").commit();return false;}
   return true;
  }catch(Exception e){return false;}
 }
 static synchronized String read(Context c){
  JSONObject r=current(c);
  if(r==null)return "null";
  if(r.optLong("until")<=System.currentTimeMillis()){
   finish(c,r);
   return "null";
  }
  return r.toString();
 }
 static synchronized void cancel(Context c,String token){
  JSONObject r=current(c);
  if(r==null||!token.equals(r.optString("token")))return;
  prefs(c).edit().putString(KEY,"null").commit();
  c.getSystemService(AlarmManager.class).cancel(intent(c,token));
 }
 static synchronized void restore(Context c){
  JSONObject r=current(c);
  if(r==null)return;
  if(r.optLong("until")<=System.currentTimeMillis()){finish(c,r);return;}
  try{schedule(c,r);}catch(Exception e){android.util.Log.w("Ritm","Cannot restore timer",e);}
 }
 // Both the receiver and the UI poll hold the same lock. Clear this token
 // before posting so a late broadcast never increments a repeated goal twice.
 private static void finish(Context c,JSONObject r){
  String day=r.optString("day"),key=r.optString("key");
  if(r.optBoolean("extra",false))GoalReceiver.repeat(c,day,key);
  else GoalReceiver.write(c,day,key,true);
  cancel(c,r.optString("token"));
  try{
   String sound=r.optString("sound","default");
   String id=WeekendQuiet.active(c)?WeekendQuiet.channel(c):channel(c,sound).getId();
   Notification notification=new Notification.Builder(c,id)
    .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
    .setCategory(Notification.CATEGORY_ALARM)
    .setContentTitle("Занятие выполнено").setContentText(r.optString("name"))
    .setContentIntent(open(c)).setAutoCancel(true).build();
   c.getSystemService(NotificationManager.class).notify(NOTIFICATION,notification);
  }catch(RuntimeException e){android.util.Log.w("Ritm","Cannot post timer notification",e);}
 }
 @Override public void onReceive(Context c,Intent i){
  String action=i.getAction();
  if(Intent.ACTION_BOOT_COMPLETED.equals(action)||Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)
     ||"android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED".equals(action)){
   restore(c);return;
  }
  synchronized(ActivityTimerReceiver.class){
   JSONObject r=current(c);
   if(r==null||!r.optString("token").equals(i.getStringExtra("token")))return;
   restore(c);
  }
 }
}
