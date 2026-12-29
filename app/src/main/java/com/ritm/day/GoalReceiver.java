package com.ritm.day;
import android.app.*;
import android.content.*;
import java.text.SimpleDateFormat;
import java.util.*;
import org.json.*;
public class GoalReceiver extends BroadcastReceiver {
 public static String day(){return new SimpleDateFormat("yyyy-MM-dd",Locale.US).format(new Date());}
 public static synchronized String read(Context c,String day){return c.getSharedPreferences("daily_goals",0).getString(day,"{}");}
 public static synchronized boolean write(Context c,String day,String key,boolean value){
  if(day==null||key==null||key.isEmpty())return false;
  try{
   JSONObject obj=new JSONObject(read(c,day));
   if(value)obj.put(key,true);else obj.remove(key);
   return c.getSharedPreferences("daily_goals",0).edit().putString(day,obj.toString()).commit();
  }catch(JSONException ignored){return false;}
 }
 public static synchronized boolean repeat(Context c,String day,String key){if(day==null||key==null||key.isEmpty())return false;try{JSONObject obj=new JSONObject(read(c,day));String extra="extra:"+key;obj.put(extra,Math.max(0,obj.optLong(extra,0))+1);return c.getSharedPreferences("daily_goals",0).edit().putString(day,obj.toString()).commit();}catch(JSONException e){return false;}}
 public static PendingIntent action(Context c,Intent event,long token){Intent i=new Intent(c,GoalReceiver.class).putExtra("goalKey",event.getStringExtra("goalKey")).putExtra("day",event.getStringExtra("goalDay")).putExtra("token",token).putExtra("request",event.getIntExtra("request",0));i.setData(android.net.Uri.parse("ritm://goal/"+event.getIntExtra("request",0)+"/"+token+"/"+event.getStringExtra("goalDay")));return PendingIntent.getBroadcast(c,0,i,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);}
 @Override public void onReceive(Context c,Intent i){write(c,i.getStringExtra("day"),i.getStringExtra("goalKey"),true);long token=i.getLongExtra("token",-1);if(token!=-1){try{c.startService(new Intent(c,RingingService.class).setAction("stop").putExtra("token",token));}catch(RuntimeException ignored){}}else c.getSystemService(NotificationManager.class).cancel(i.getIntExtra("request",0));}
}
