package com.shkola81.schedule;

import android.content.Context;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.BaseAdapter;
import android.widget.ImageView;
import android.widget.TextView;

import java.util.List;

/** Список публикаций с расписанием. */
public class ScheduleAdapter extends BaseAdapter {

    private final Context context;
    private final List<ScheduleItem> items;
    private final ImageLoader loader;
    private final LayoutInflater inflater;

    public ScheduleAdapter(Context context, List<ScheduleItem> items) {
        this.context = context;
        this.items = items;
        this.loader = ImageLoader.get(context);
        this.inflater = LayoutInflater.from(context);
    }

    @Override
    public int getCount() {
        return items.size();
    }

    @Override
    public ScheduleItem getItem(int position) {
        return items.get(position);
    }

    @Override
    public long getItemId(int position) {
        return position;
    }

    private static class Holder {
        ImageView thumb;
        TextView badge;
        TextView title;
        TextView date;
        TextView published;
    }

    @Override
    public View getView(int position, View convertView, ViewGroup parent) {
        View view = convertView;
        Holder holder;
        if (view == null) {
            view = inflater.inflate(R.layout.item_schedule, parent, false);
            holder = new Holder();
            holder.thumb = view.findViewById(R.id.thumb);
            holder.badge = view.findViewById(R.id.badge);
            holder.title = view.findViewById(R.id.title);
            holder.date = view.findViewById(R.id.date);
            holder.published = view.findViewById(R.id.published);
            view.setTag(holder);
        } else {
            holder = (Holder) view.getTag();
        }

        ScheduleItem item = items.get(position);

        String weekday = Utils.weekdayFromTitle(item.title);
        if (weekday.isEmpty() && item.hasTargetDate()) {
            weekday = Utils.weekdayName(item.day, item.month, item.year);
        }
        holder.title.setText(weekday.isEmpty() ? item.title : weekday);

        if (item.hasTargetDate()) {
            holder.date.setText(Utils.formatDateHuman(item.day, item.month, item.year));
        } else {
            holder.date.setText(item.title);
        }

        String published = Utils.formatPublished(item.publishedMs);
        holder.published.setText(context.getString(R.string.published_at, published));

        String badge = Utils.relativeBadge(item);
        if (badge != null) {
            holder.badge.setText(badge);
            holder.badge.setVisibility(View.VISIBLE);
        } else {
            holder.badge.setVisibility(View.GONE);
        }

        String url = item.thumbUrl != null && !item.thumbUrl.isEmpty()
                ? item.thumbUrl : item.imageUrl;
        Object tag = holder.thumb.getTag(R.id.tag_url);
        if (tag == null || !tag.equals(url)) {
            holder.thumb.setImageBitmap(null);
        }
        loader.load(url, holder.thumb, 900, 300);

        return view;
    }
}
