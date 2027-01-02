package com.ritm.day;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import java.util.Calendar;

final class WeekendQuiet {
 static final String KEY="ritm_weekend_quiet";
 static boolean active(Context c){
  return activeAt(c.getSharedPreferences("ritm_app_data",0).getString(KEY,""),Calendar.getInstance());
 }
 static boolean activeAt(String time,Calendar now){
  int day=now.get(Calendar.DAY_OF_WEEK);
  if(day!=Calendar.SATURDAY && day!=Calendar.SUNDAY)return false;
  if(time==null || !time.matches("([01][0-9]|2[0-3]):[0-5][0-9]"))return false;
  int limit=Integer.parseInt(time.substring(0,2))*60+Integer.parseInt(time.substring(3));
  return now.get(Calendar.HOUR_OF_DAY)*60+now.get(Calendar.MINUTE)<limit;
 }
 static String channel(Context c){
  String id="ritm_weekend_silent";
  NotificationChannel ch=new NotificationChannel(id,"Тихие выходные",NotificationManager.IMPORTANCE_LOW);
  ch.setSound(null,null);
  ch.enableVibration(false);
  c.getSystemService(NotificationManager.class).createNotificationChannel(ch);
  return id;
 }
}
