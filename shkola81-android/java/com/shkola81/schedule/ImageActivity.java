package com.shkola81.schedule;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Bitmap;
import android.os.Bundle;
import android.util.DisplayMetrics;
import android.view.View;
import android.widget.ImageButton;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

public class ImageActivity extends Activity {

    public static final String EXTRA_IMAGE = "extra_image";
    public static final String EXTRA_TITLE = "extra_title";
    public static final String EXTRA_POST = "extra_post";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_image);

        final ZoomableImageView imageView = (ZoomableImageView) findViewById(R.id.image);
        final ProgressBar progress = (ProgressBar) findViewById(R.id.progress);
        TextView titleView = (TextView) findViewById(R.id.title);
        ImageButton back = (ImageButton) findViewById(R.id.back);
        ImageButton share = (ImageButton) findViewById(R.id.share);

        final String url = getIntent().getStringExtra(EXTRA_IMAGE);
        final String title = getIntent().getStringExtra(EXTRA_TITLE);
        final String post = getIntent().getStringExtra(EXTRA_POST);

        if (title != null && !title.isEmpty()) {
            titleView.setText(title);
        }

        back.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                finish();
            }
        });

        share.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                String text = (title == null ? "Расписание" : title);
                if (post != null && !post.isEmpty()) text += "\n" + post;
                Intent send = new Intent(Intent.ACTION_SEND);
                send.setType("text/plain");
                send.putExtra(Intent.EXTRA_SUBJECT, "Расписание");
                send.putExtra(Intent.EXTRA_TEXT, text);
                startActivity(Intent.createChooser(send, getString(R.string.share)));
            }
        });

        DisplayMetrics dm = getResources().getDisplayMetrics();
        int reqW = Math.min(dm.widthPixels, 2400);
        int reqH = Math.min(dm.heightPixels, 3200);
        ImageLoader.get(this).loadFull(url, reqW, reqH, new ImageLoader.Callback() {
            @Override
            public void onLoaded(Bitmap bitmap) {
                if (isFinishing() || isDestroyed()) return;
                progress.setVisibility(View.GONE);
                imageView.setImageBitmap(bitmap);
            }

            @Override
            public void onError() {
                if (isFinishing() || isDestroyed()) return;
                progress.setVisibility(View.GONE);
                Toast.makeText(ImageActivity.this,
                        "Не удалось загрузить фото", Toast.LENGTH_LONG).show();
            }
        });
    }
}
