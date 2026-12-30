package com.ritm.day;

import android.app.*;
import android.content.*;
import android.os.*;
import android.text.TextUtils;
import org.json.*;
import java.text.SimpleDateFormat;
import java.util.*;

public class QuickCaptureReceiver extends android.content.BroadcastReceiver {
    public static final String CHANNEL="ritm_quick_capture_2";
    public static final int NOTIFICATION_ID=41207;
    private static final String KEY="quick_records";
    public static final String INPUT="quick_text";

    static void ensureChannel(Context ctx){
        if(Build.VERSION.SDK_INT>=26){
            NotificationManager nm=(NotificationManager)ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            NotificationChannel ch=new NotificationChannel(CHANNEL,"Быстрая запись",NotificationManager.IMPORTANCE_DEFAULT);
            ch.setDescription("Расходы, покупки, вода и спорт");
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            ch.setSound(null,null);
            nm.createNotificationChannel(ch);
        }
    }
    public static JSONArray read(Context ctx){
        try{return new JSONArray(ctx.getSharedPreferences("quick_capture",0).getString(KEY,"[]"));}
        catch(Exception ex){return new JSONArray();}
    }
    public static synchronized String save(Context ctx,String type,String content){
        JSONArray items=read(ctx);String value=content==null?"":content.trim();
        if(value.isEmpty())return "Пустая запись";
        String stamp=new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss",Locale.US).format(new Date());
        String[] chunks=(type.equals("buy")||type.equals("do"))?value.split("[,;\\n]"):new String[]{value};
        int count=0;
        for(String chunk:chunks){
            String text=chunk.trim();if(text.isEmpty())continue;
            JSONObject record=new JSONObject();
            try{
                record.put("id",UUID.randomUUID().toString());record.put("type",type);record.put("date",stamp);
                if(type.equals("expense")||type.equals("income")){
                    String expr="\\d+(?:[.,]\\d{1,2})?(?:\\s*[+−-]\\s*\\d+(?:[.,]\\d{1,2})?)*";
                    java.util.regex.Matcher matcher=java.util.regex.Pattern.compile("^(.*?)[\\s:]+("+expr+")\\s*(?:₽|р\\.?|руб\\.?)?$",java.util.regex.Pattern.CASE_INSENSITIVE).matcher(text);
                    String title=text, formula=null;
                    if(matcher.matches()){title=matcher.group(1).trim();formula=matcher.group(2);}
                    else{matcher=java.util.regex.Pattern.compile("^("+expr+")\\s*(?:₽|р\\.?|руб\\.?)?\\s+(.+)$",java.util.regex.Pattern.CASE_INSENSITIVE).matcher(text);if(matcher.matches()){formula=matcher.group(1);title=matcher.group(2).trim();}}
                    record.put("title",title);record.put("amount",JSONObject.NULL);
                    if(formula!=null){String normalized=formula.replaceAll("\\s+","").replace(',','.').replace('−','-');java.math.BigDecimal sum=java.math.BigDecimal.ZERO;java.util.regex.Matcher terms=java.util.regex.Pattern.compile("[+-]?\\d+(?:\\.\\d{1,2})?").matcher(normalized);while(terms.find())sum=sum.add(new java.math.BigDecimal(terms.group()));if(sum.signum()>0&&sum.compareTo(new java.math.BigDecimal("90071992547409.91"))<=0){record.put("amount",sum.doubleValue());if(normalized.contains("+")||normalized.contains("-"))record.put("expression",normalized);}}

                }else{
                    record.put("title",text.replaceFirst("(?i)^купить\\s+",""));
                    record.put("done",false);
                }
                items.put(record);count++;
            }catch(Exception ignored){}
        }
        ctx.getSharedPreferences("quick_capture",0).edit().putString(KEY,items.toString()).commit();
        return "Добавлено: "+count;
    }
    public static synchronized boolean saveFinancial(Context ctx,String type,String category,double amount,String targetId,String comment,String expression){
        if((!"expense".equals(type)&&!"income".equals(type))||category==null||category.trim().isEmpty()||Double.isNaN(amount)||Double.isInfinite(amount)||amount<=0)return false;
        try{JSONArray items=read(ctx);JSONObject record=new JSONObject();record.put("id",UUID.randomUUID().toString());record.put("type",type);record.put("title",category);record.put("category",category);record.put("comment",comment==null?"":comment.trim());record.put("amount",amount);record.put("expression",expression==null?"":expression);record.put("targetId","expense".equals(type)?targetId:"");record.put("date",new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss",Locale.US).format(new Date()));items.put(record);return ctx.getSharedPreferences("quick_capture",0).edit().putString(KEY,items.toString()).commit();}catch(Exception e){return false;}
    }
    public static synchronized boolean updateFinancial(Context ctx,String id,String category,double amount,String targetId,String comment,String expression){
        if(id==null||category==null||category.trim().isEmpty()||Double.isNaN(amount)||Double.isInfinite(amount)||amount<=0)return false;
        try{JSONArray items=read(ctx);for(int i=0;i<items.length();i++){JSONObject r=items.optJSONObject(i);if(r==null||!id.equals(r.optString("id")))continue;String type=r.optString("type");if(!"expense".equals(type)&&!"income".equals(type))return false;r.put("title",category);r.put("category",category);r.put("comment",comment==null?"":comment.trim());r.put("amount",amount);r.put("expression",expression==null?"":expression);r.put("targetId","expense".equals(type)?targetId:"");return ctx.getSharedPreferences("quick_capture",0).edit().putString(KEY,items.toString()).commit();}}catch(Exception e){return false;}return false;
    }
    // A whole import is one preference commit. The lock is shared with normal
    // entry edits and quick notification writes, so no existing record is lost.
    public static synchronized int appendMarketplace(Context ctx,String payload){
        try{
            JSONArray incoming=new JSONArray(payload),items=read(ctx);
            if(incoming.length()==0||incoming.length()>500)return -1;
            Set<String> keys=new HashSet<>(),ids=new HashSet<>();Map<String,Integer> positions=new HashMap<>();
            for(int i=0;i<items.length();i++){
                JSONObject r=items.optJSONObject(i);if(r==null)continue;
                keys.add(r.optString("marketKey"));ids.add(r.optString("id"));positions.put(r.optString("marketKey"),i);
            }
            String batch=incoming.getJSONObject(0).getString("marketBatch");
            if(!batch.startsWith("market-"))return -1;
            SimpleDateFormat fmt=new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss",Locale.US);fmt.setLenient(false);
            for(int i=0;i<incoming.length();i++){
                JSONObject r=incoming.getJSONObject(i);
                double amount=r.getDouble("amount");String key=r.getString("marketKey"),id=r.getString("id"),date=r.getString("date");
                if(!"expense".equals(r.getString("type"))||!batch.equals(r.getString("marketBatch"))||key.isEmpty()||id.isEmpty()||!ids.add(id)||r.getString("category").trim().isEmpty()||r.getString("comment").trim().isEmpty()||!r.has("targetId")||!date.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}T12:00:00")||Double.isNaN(amount)||Double.isInfinite(amount)||amount<=0||amount>1e10)return -1;
                fmt.parse(date);
                r.remove("marketPrevious");
                if(r.has("replaceMarketId")){
                    Integer pos=positions.remove(key);if(pos==null)return -1;
                    JSONObject old=items.getJSONObject(pos);
                    if(!"expense".equals(old.optString("type"))||!old.getString("id").equals(r.getString("replaceMarketId"))||!old.getString("marketBatch").equals(r.getString("replaceMarketBatch")))return -1;
                    r.remove("replaceMarketId");r.remove("replaceMarketBatch");
                    r.put("id",old.getString("id"));r.put("marketPrevious",old);items.put(pos,r);
                }else{if(!keys.add(key))return -1;items.put(r);}
            }
            return ctx.getSharedPreferences("quick_capture",0).edit().putString(KEY,items.toString()).commit()?incoming.length():-1;
        }catch(Exception e){return -1;}
    }
    public static synchronized int undoMarketplace(Context ctx,String batch){
        if(batch==null||!batch.startsWith("market-"))return -1;
        try{
            JSONArray src=read(ctx),dst=new JSONArray();int count=0;
            for(int i=0;i<src.length();i++){
                JSONObject r=src.optJSONObject(i);
                if(r!=null&&"expense".equals(r.optString("type"))&&batch.equals(r.optString("marketBatch"))){
                    count++;
                    JSONObject old=r.optJSONObject("marketPrevious");
                    if(old!=null)dst.put(old);
                }
                else dst.put(src.get(i));
            }
            if(count==0)return 0;
            return ctx.getSharedPreferences("quick_capture",0).edit().putString(KEY,dst.toString()).commit()?count:-1;
        }catch(Exception e){return -1;}
    }
    public static synchronized boolean renameCategory(Context ctx,String type,String before,String after){
        JSONArray items=read(ctx);
        try{
            for(int i=0;i<items.length();i++){
                JSONObject item=items.optJSONObject(i);
                if(item==null||!type.equals(item.optString("type")))continue;
                String title=item.optString("title");
                if(title.equals(before)||title.startsWith(before+" / ")){String renamed=after+title.substring(before.length());item.put("title",renamed);if(item.has("category"))item.put("category",renamed);}
            }
            return ctx.getSharedPreferences("quick_capture",0).edit().putString(KEY,items.toString()).commit();
        }catch(Exception e){return false;}
    }
    public static synchronized void delete(Context ctx,String id){
        JSONArray src=read(ctx),dst=new JSONArray();
        for(int i=0;i<src.length();i++){
            JSONObject o=src.optJSONObject(i);
            if(o!=null&&!id.equals(o.optString("id")))dst.put(o);
        }
        ctx.getSharedPreferences("quick_capture",0).edit().putString(KEY,dst.toString()).commit();
    }
    public static synchronized void toggle(Context ctx,String id,boolean done){
        JSONArray src=read(ctx);
        for(int i=0;i<src.length();i++){
            JSONObject o=src.optJSONObject(i);
            if(o!=null&&id.equals(o.optString("id"))){try{o.put("done",done);}catch(Exception ignored){}}
        }
        ctx.getSharedPreferences("quick_capture",0).edit().putString(KEY,src.toString()).commit();
    }
    private static final class Progress {
        int total,done;
        String next;
        int nextTime=Integer.MAX_VALUE;
    }
    // Use the same [timelineId,eventId] keys and chronological order as symbolGoals().
    private static Progress progress(Context ctx,String symbol,String day) throws JSONException {
        Progress p=new Progress();
        String raw=ctx.getSharedPreferences("ritm_app_data",0).getString("ritmStore","{}");
        JSONArray tabs=new JSONObject(raw).optJSONArray("tabs");
        JSONObject goals=new JSONObject(GoalReceiver.read(ctx,day));
        if(tabs==null)return p;
        Set<String> seen=new HashSet<>();
        for(int i=0;i<tabs.length();i++){
            JSONObject tab=tabs.getJSONObject(i);
            JSONArray events=tab.optJSONArray("events");
            if(events==null)continue;
            for(int j=0;j<events.length();j++){
                JSONObject e=events.getJSONObject(j);
                if(!Boolean.TRUE.equals(e.opt("goal"))||!symbol.equals(e.optString("lifeSymbol")))continue;
                String key=new JSONArray().put(tab.get("id")).put(e.get("id")).toString().replace("\\/", "/");
                if(!seen.add(key))continue;
                int time=e.optInt("start",0);
                p.total++;
                if(Boolean.TRUE.equals(goals.opt(key)))p.done++;
                else if(time<p.nextTime){p.nextTime=time;p.next=key;}
            }
        }
        return p;
    }
    private static final Map<String,Long> lastTap=new HashMap<>();
    static String mark(Context ctx,String symbol)throws JSONException {
        if(!"sport".equals(symbol)&&!"water".equals(symbol))return "Неизвестное занятие";
        synchronized(GoalReceiver.class){
            String day=GoalReceiver.day();
            Progress p=progress(ctx,symbol,day);
            boolean water="water".equals(symbol);
            String label=water?"Вода":"Спорт";
            if(p.total==0)return "Привяжи занятие к значку «"+label+"» на таймлайне";
            if(p.next==null)return water?"Вся вода на сегодня уже отмечена":"Все тренировки отмечены. Повтор можно добавить в приложении.";
            long now=SystemClock.elapsedRealtime();
            Long last=lastTap.get(symbol);
            if(last!=null&&now-last<2000L)return "Уже отмечено · "+label+" "+p.done+"/"+p.total;
            String key=p.next;
            JSONObject timer=parseTimer(ctx);
            if(timer!=null&&day.equals(timer.optString("day"))&&key.equals(timer.optString("key")))
                return "Таймер уже запущен. Отметка появится после сигнала";
            if(!GoalReceiver.write(ctx,day,key,true))return "Не удалось сохранить отметку";
            lastTap.put(symbol,now);
            Progress saved=progress(ctx,symbol,day);
            if(saved.done<=p.done)return "Отметка не сохранена";
            return "✓ "+label+" "+saved.done+"/"+saved.total;
        }
    }
    private static JSONObject parseTimer(Context ctx){
        try{return new JSONObject(ActivityTimerReceiver.prefs(ctx).getString(ActivityTimerReceiver.KEY,"null"));}
        catch(JSONException ignored){return null;}
    }
    private static android.widget.RemoteViews buttons(Context ctx,boolean big,String day){
        android.widget.RemoteViews view=new android.widget.RemoteViews(ctx.getPackageName(),big?R.layout.quick_expanded:R.layout.quick_notification);
        int[] ids={R.id.quick_expense,R.id.quick_buy,R.id.quick_water,R.id.quick_sport};
        String[] types={"expense","buy","water","sport"};
        for(int i=0;i<types.length;i++){
            String type=types[i];
            int flags=PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE;
            PendingIntent tap;
            if(i<2){
                Intent direct=new Intent(ctx,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP|Intent.FLAG_ACTIVITY_CLEAR_TOP).putExtra("quickSection",type);
                tap=PendingIntent.getActivity(ctx,41220+i,direct,flags);
            }else{
                Intent direct=new Intent(ctx,QuickInputActivity.class)
                    .setAction("com.ritm.day.MARK_"+type)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_EXCLUDE_FROM_RECENTS|Intent.FLAG_ACTIVITY_NO_HISTORY)
                    .putExtra("symbol",type);
                tap=PendingIntent.getActivity(ctx,41230+i,direct,flags);
                try{
                    Progress p=progress(ctx,type,day);
                    String name=i==2?"Вода":"Спорт";
                    view.setTextViewText(ids[i],name+(p.total==0?"":(big?" ":"\n")+p.done+"/"+p.total));
                }catch(JSONException ignored){}
            }
            view.setOnClickPendingIntent(ids[i],tap);
        }
        return view;
    }
    private static final String ROLLOVER="com.ritm.day.REFRESH_DAILY_COUNTERS";
    static long nextMidnight(long now,TimeZone zone){
        Calendar c=Calendar.getInstance(zone);
        c.setTimeInMillis(now);
        c.add(Calendar.DAY_OF_MONTH,1);
        c.set(Calendar.HOUR_OF_DAY,0);
        c.set(Calendar.MINUTE,0);
        c.set(Calendar.SECOND,0);
        c.set(Calendar.MILLISECOND,0);
        return c.getTimeInMillis();
    }

    // Reschedule a single silent refresh using the local calendar, including DST days.
    // PendingIntent identity is independent of reminders and countdown timers.
    private static void scheduleRollover(Context ctx,long now){
        AlarmManager alarms=(AlarmManager)ctx.getSystemService(Context.ALARM_SERVICE);
        if(alarms==null)return;
        PendingIntent pi=PendingIntent.getBroadcast(ctx,41258,
            new Intent(ctx,QuickCaptureReceiver.class).setAction(ROLLOVER),
            PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        long when=nextMidnight(now,TimeZone.getDefault());
        try{
            if(Build.VERSION.SDK_INT<31||alarms.canScheduleExactAlarms()){
                alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,when,pi);
                return;
            }
        }catch(SecurityException revoked){ /* user changed exact-alarm access */ }
        alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,when,pi);
    }

    public static synchronized void show(Context ctx){
        long now=System.currentTimeMillis();
        String day=new SimpleDateFormat("yyyy-MM-dd",Locale.US).format(new Date(now));
        if(Build.VERSION.SDK_INT>=23)try{scheduleRollover(ctx,now);}
        catch(RuntimeException e){android.util.Log.w("Ritm","Daily counter refresh unavailable",e);}

        ensureChannel(ctx);
        NotificationManager manager=(NotificationManager)ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        Intent openIntent=new Intent(ctx,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP|Intent.FLAG_ACTIVITY_CLEAR_TOP).putExtra("quickOpen",true);
        PendingIntent open=PendingIntent.getActivity(ctx,41209,openIntent,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder builder=Build.VERSION.SDK_INT>=26?new Notification.Builder(ctx,CHANNEL):new Notification.Builder(ctx);
        builder.setSmallIcon(android.R.drawable.ic_menu_edit)
            .setContentTitle("Ритм дня · Быстрая запись")
            .setContentText("Расход · Купить · Вода · Спорт")
            .setOngoing(true).setOnlyAlertOnce(true).setContentIntent(open)
            .setVisibility(Notification.VISIBILITY_PUBLIC).setShowWhen(false)
            .setPriority(Notification.PRIORITY_DEFAULT).setSound(null);
        boolean unlocked=Build.VERSION.SDK_INT<24||((UserManager)ctx.getSystemService(Context.USER_SERVICE)).isUserUnlocked();
        if(!unlocked)builder.setContentText("Разблокируйте телефон один раз после перезагрузки");
        if(unlocked && Build.VERSION.SDK_INT>=24){
            builder.setCustomContentView(buttons(ctx,false,day)).setCustomBigContentView(buttons(ctx,true,day))
                .setStyle(new Notification.DecoratedCustomViewStyle());
        }
        try{manager.notify(NOTIFICATION_ID,builder.build());}catch(SecurityException ignored){}
    }
    @Override public void onReceive(Context ctx,Intent intent){
        String action=intent==null?"":intent.getAction();
        if(ROLLOVER.equals(action)||Intent.ACTION_DATE_CHANGED.equals(action)||
           Intent.ACTION_TIME_CHANGED.equals(action)||Intent.ACTION_TIMEZONE_CHANGED.equals(action)||
           "android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED".equals(action)||
           Intent.ACTION_LOCKED_BOOT_COMPLETED.equals(action)||Intent.ACTION_BOOT_COMPLETED.equals(action)||Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)||"com.ritm.day.SHOW_QUICK".equals(action)){
            show(ctx);return;
        }
        if(!"com.ritm.day.QUICK_SAVE".equals(action))return;
        if(Build.VERSION.SDK_INT>=24&&!((UserManager)ctx.getSystemService(Context.USER_SERVICE)).isUserUnlocked())return;
        Bundle input=RemoteInput.getResultsFromIntent(intent);
        if(input==null)return;
        CharSequence value=input.getCharSequence(INPUT);
        if(value==null||TextUtils.isEmpty(value.toString().trim()))return;
        save(ctx,intent.getStringExtra("type")!=null?intent.getStringExtra("type"):"buy",value.toString());
        show(ctx);
    }
}
