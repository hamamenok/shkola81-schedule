package com.shkola81.schedule;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.widget.AdapterView;
import android.widget.Button;
import android.widget.ImageButton;
import android.widget.ListView;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends Activity {

    private static final long AUTO_REFRESH_MS = 30L * 60L * 1000L;

    private final List<ScheduleItem> items = new ArrayList<>();
    private ScheduleAdapter adapter;
    private ListView listView;
    private View emptyView;
    private TextView emptyTitle;
    private TextView emptyText;
    private TextView footer;
    private ProgressBar progress;
    private ImageButton refreshButton;

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private volatile boolean loading;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);

        listView = (ListView) findViewById(R.id.list);
        emptyView = findViewById(R.id.empty);
        emptyTitle = (TextView) findViewById(R.id.emptyTitle);
        emptyText = (TextView) findViewById(R.id.emptyText);
        footer = (TextView) findViewById(R.id.footer);
        progress = (ProgressBar) findViewById(R.id.progress);
        refreshButton = (ImageButton) findViewById(R.id.refresh);

        adapter = new ScheduleAdapter(this, items);
        listView.setAdapter(adapter);

        listView.setOnItemClickListener(new AdapterView.OnItemClickListener() {
            @Override
            public void onItemClick(AdapterView<?> parent, View view, int position, long id) {
                openItem(items.get(position));
            }
        });

        refreshButton.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                requestRefresh(true);
            }
        });

        View retry = findViewById(R.id.retry);
        retry.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                requestRefresh(true);
            }
        });

        List<ScheduleItem> cached = ScheduleRepository.loadCache(this);
        if (!cached.isEmpty()) {
            items.clear();
            items.addAll(cached);
            adapter.notifyDataSetChanged();
        }
        updateEmpty(false);
        updateFooter(null);

        requestRefresh(false);
    }

    @Override
    protected void onResume() {
        super.onResume();
        long last = ScheduleRepository.lastFetch(this);
        if (System.currentTimeMillis() - last > AUTO_REFRESH_MS) {
            requestRefresh(false);
        }
    }

    @Override
    protected void onDestroy() {
        executor.shutdownNow();
        super.onDestroy();
    }

    private void requestRefresh(final boolean userInitiated) {
        if (loading) return;
        loading = true;
        progress.setVisibility(View.VISIBLE);
        refreshButton.setEnabled(false);
        updateEmpty(false);

        executor.execute(new Runnable() {
            @Override
            public void run() {
                final ScheduleRepository.Result result =
                        ScheduleRepository.fetch(getApplicationContext());
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        if (isFinishing() || isDestroyed()) return;
                        loading = false;
                        progress.setVisibility(View.GONE);
                        refreshButton.setEnabled(true);

                        if (result.isSuccess()) {
                            items.clear();
                            items.addAll(result.items);
                            adapter.notifyDataSetChanged();
                            ScheduleRepository.saveCache(getApplicationContext(), result.items);
                            ScheduleRepository.setLastFetch(
                                    getApplicationContext(), System.currentTimeMillis());
                            ScheduleRepository.setLastSource(
                                    getApplicationContext(), result.source);
                            updateFooter(result.source);
                            updateEmpty(false);
                            if (userInitiated) {
                                Toast.makeText(MainActivity.this,
                                        "Расписание обновлено", Toast.LENGTH_SHORT).show();
                            }
                        } else {
                            updateEmpty(true);
                            if (!items.isEmpty()) {
                                Toast.makeText(MainActivity.this,
                                        "Не удалось обновить. Показаны сохранённые данные.",
                                        Toast.LENGTH_LONG).show();
                            }
                        }
                    }
                });
            }
        });
    }

    private void updateEmpty(boolean error) {
        boolean show = items.isEmpty() && !loading;
        emptyView.setVisibility(show ? View.VISIBLE : View.GONE);
        if (!show) return;
        if (error) {
            emptyTitle.setText("Не удалось загрузить");
        } else {
            emptyTitle.setText(R.string.empty_title);
        }
        emptyText.setText(R.string.empty_text);
    }

    private void updateFooter(String source) {
        long last = ScheduleRepository.lastFetch(this);
        if (last > 0) {
            if (source == null) source = ScheduleRepository.lastSource(this);
            String src = source == null ? "@shkila81"
                    : ("t.me".equals(source) ? "источник: t.me"
                    : ("mirror".equals(source) ? "источник: зеркало" : "источник: RSS-мост"));
            footer.setText("Обновлено: " + Utils.formatUpdated(last) + " • " + src);
        } else {
            footer.setText(R.string.from_telegram);
        }
    }

    private void openItem(ScheduleItem item) {
        String title = Utils.weekdayFromTitle(item.title);
        if (title.isEmpty() && item.hasTargetDate()) {
            title = Utils.weekdayName(item.day, item.month, item.year);
        }
        String subtitle = item.hasTargetDate()
                ? Utils.formatDateHuman(item.day, item.month, item.year)
                : item.title;

        Intent intent = new Intent(this, ImageActivity.class);
        intent.putExtra(ImageActivity.EXTRA_IMAGE, item.imageUrl);
        intent.putExtra(ImageActivity.EXTRA_TITLE, title + " • " + subtitle);
        intent.putExtra(ImageActivity.EXTRA_POST, item.postUrl);
        startActivity(intent);
    }
}
