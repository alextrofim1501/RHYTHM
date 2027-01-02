package com.ritm.day;
import android.app.*;
import android.content.*;
import android.media.*;
import android.os.*;
import java.util.ArrayDeque;
public class RingingService extends Service {
 private static final int ID=900001;
 private final Handler handler=new Handler(Looper.getMainLooper());
 private final ArrayDeque<Intent> queue=new ArrayDeque<>();
 private MediaPlayer player; private Intent current; private long token;
 private final Runnable playAgain=()->play();
 private final Runnable timeout=()->advance();
 @Override public IBinder onBind(Intent i){return null;}
 @Override public int onStartCommand(Intent i,int flags,int startId){
  if(i==null){stopSelf();return START_NOT_STICKY;}
  if("stop".equals(i.getAction())){if(current!=null&&i.getLongExtra("token",-1)==token)advance();else if(current==null)stopSelf();return START_NOT_STICKY;}
  queue.add(new Intent(i));if(current==null)advance();return START_NOT_STICKY;
 }
 private void release(){handler.removeCallbacks(playAgain);handler.removeCallbacks(timeout);if(player!=null){try{player.release();}catch(Exception ignored){}player=null;}}
 private void advance(){release();current=queue.poll();if(WeekendQuiet.active(this)){queue.clear();current=null;}if(current==null){stopForeground(true);stopSelf();return;}token=SystemClock.elapsedRealtimeNanos();
  NotificationManager nm=getSystemService(NotificationManager.class);String channel="ritm_repeat_v13";
  NotificationChannel ch=new NotificationChannel(channel,"Повторяющиеся сигналы",NotificationManager.IMPORTANCE_HIGH);ch.setSound(null,null);ch.enableVibration(true);ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);nm.createNotificationChannel(ch);
  PendingIntent stop=PendingIntent.getService(this,0,new Intent(this,RingingService.class).setAction("stop").putExtra("token",token),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
  PendingIntent open=PendingIntent.getActivity(this,0,new Intent(this,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP).putExtra("ack",token),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
  String title="end".equals(current.getStringExtra("phase"))?"Пора заканчивать!":"Пора начинать!";
  Notification.Builder b=new Notification.Builder(this,channel).setSmallIcon(android.R.drawable.ic_lock_idle_alarm).setContentTitle(title).setContentText(current.getStringExtra("name")).setStyle(new Notification.BigTextStyle().bigText(current.getStringExtra("name"))).setContentIntent(open).setOngoing(true).setOnlyAlertOnce(true).addAction(new Notification.Action.Builder(null,"Остановить сигнал",stop).build()).setVisibility(Notification.VISIBILITY_PUBLIC);if(current.getBooleanExtra("goal",false))b.addAction(new Notification.Action.Builder(null,"✓ Выполнено",GoalReceiver.action(this,current,token)).build());Notification n=b.build();
  startForeground(ID,n);play();handler.postDelayed(timeout,60000);
 }
 private void play(){if(current==null)return;if(WeekendQuiet.active(this)){advance();return;}try{if(player!=null)player.release();String sound=current.getStringExtra("sound");player=MediaPlayer.create(this,Reminder.soundRes(sound==null?"default":sound),new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build(),0);if(player!=null){player.setOnCompletionListener(p->{if(p==player){p.release();player=null;if(!current.getBooleanExtra("repeat",false)||"stick".equals(sound))advance();else handler.postDelayed(playAgain,2500);}});player.start();}else handler.postDelayed(playAgain,2500);}catch(Exception e){handler.postDelayed(playAgain,2500);}}
 @Override public void onDestroy(){release();queue.clear();super.onDestroy();}
}
