package com.ritm.day;
import android.app.*;import android.content.*;import android.os.*;import android.net.Uri;import android.media.AudioAttributes;
public class Reminder extends BroadcastReceiver {
 public static int soundRes(String s){switch(s){case "play":return R.raw.play_tone;case "finish":return R.raw.finish_tone;case "gentle":return R.raw.gentle_tone;case "chime":return R.raw.chime_tone;default:return R.raw.default_tone;}}
 public void onReceive(Context c,Intent i){String sound=i.getStringExtra("sound");if(sound==null)sound="default"; boolean end="end".equals(i.getStringExtra("phase"));
 NotificationManager n=(NotificationManager)c.getSystemService(Context.NOTIFICATION_SERVICE);String channel="routine_v11_"+sound;
 NotificationChannel ch=new NotificationChannel(channel,"Ритм дня: "+sound,NotificationManager.IMPORTANCE_DEFAULT);
 Uri uri=Uri.parse("android.resource://"+c.getPackageName()+"/raw/"+c.getResources().getResourceEntryName(soundRes(sound)));ch.setSound(uri,new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build());ch.enableVibration(true);ch.setVibrationPattern(new long[]{0,400,200,400});n.createNotificationChannel(ch);
 PendingIntent p=PendingIntent.getActivity(c,0,new Intent(c,MainActivity.class),PendingIntent.FLAG_IMMUTABLE);
 boolean started=false;if(i.getBooleanExtra("repeat",false)){try{c.startForegroundService(new Intent(c,RingingService.class).putExtras(i));started=true;}catch(RuntimeException ignored){}}
 if(!started)n.notify(i.getIntExtra("request",0),new Notification.Builder(c,channel).setSmallIcon(android.R.drawable.ic_lock_idle_alarm).setContentTitle(end?"Пора заканчивать":"Пора начинать").setContentText(i.getStringExtra("name")).setContentIntent(p).setAutoCancel(true).build());
 AlarmManager a=(AlarmManager)c.getSystemService(Context.ALARM_SERVICE);PendingIntent next=PendingIntent.getBroadcast(c,i.getIntExtra("request",0),i,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);java.util.Calendar time=java.util.Calendar.getInstance();time.add(java.util.Calendar.DAY_OF_YEAR,1);time.set(java.util.Calendar.SECOND,0);time.set(java.util.Calendar.MILLISECOND,0);if(Build.VERSION.SDK_INT<31||a.canScheduleExactAlarms())a.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,time.getTimeInMillis(),next);else a.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,time.getTimeInMillis(),next);
 }
}