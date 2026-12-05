package com.shkola81.schedule;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Matrix;
import android.graphics.drawable.Drawable;
import android.util.AttributeSet;
import android.view.GestureDetector;
import android.view.MotionEvent;
import android.view.ScaleGestureDetector;
import android.widget.ImageView;

/** ImageView с масштабированием щипком, перетаскиванием и двойным тапом. */
public class ZoomableImageView extends ImageView {

    private static final float MAX_SCALE_FACTOR = 6f;

    private final Matrix matrix = new Matrix();
    private final float[] values = new float[9];
    private float minScale = 1f;

    private final ScaleGestureDetector scaleDetector;
    private final GestureDetector gestureDetector;

    private float lastX;
    private float lastY;
    private boolean panning;

    public ZoomableImageView(Context context) {
        super(context);
        setScaleType(ScaleType.MATRIX);
        scaleDetector = new ScaleGestureDetector(context,
                new ScaleGestureDetector.SimpleOnScaleGestureListener() {
                    @Override
                    public boolean onScale(ScaleGestureDetector detector) {
                        float current = getScale();
                        if (current <= 0f) return false;
                        float factor = detector.getScaleFactor();
                        float max = minScale * MAX_SCALE_FACTOR;
                        if (current * factor < minScale) factor = minScale / current;
                        if (current * factor > max) factor = max / current;
                        matrix.postScale(factor, factor,
                                detector.getFocusX(), detector.getFocusY());
                        clamp();
                        setImageMatrix(matrix);
                        return true;
                    }
                });
        gestureDetector = new GestureDetector(context,
                new GestureDetector.SimpleOnGestureListener() {
                    @Override
                    public boolean onDoubleTap(MotionEvent e) {
                        float scale = getScale();
                        if (scale > minScale * 1.2f) {
                            resetMatrix();
                        } else {
                            float max = minScale * MAX_SCALE_FACTOR;
                            float factor = Math.min(2.5f, max / scale);
                            matrix.postScale(factor, factor, e.getX(), e.getY());
                            clamp();
                            setImageMatrix(matrix);
                        }
                        return true;
                    }
                });
    }

    public ZoomableImageView(Context context, AttributeSet attrs) {
        this(context);
    }

    @Override
    public void setImageBitmap(Bitmap bm) {
        super.setImageBitmap(bm);
        post(new Runnable() {
            @Override
            public void run() {
                resetMatrix();
            }
        });
    }

    @Override
    protected void onSizeChanged(int w, int h, int oldw, int oldh) {
        super.onSizeChanged(w, h, oldw, oldh);
        resetMatrix();
    }

    private void resetMatrix() {
        Drawable d = getDrawable();
        if (d == null || getWidth() == 0 || getHeight() == 0) return;
        float dw = d.getIntrinsicWidth();
        float dh = d.getIntrinsicHeight();
        if (dw <= 0 || dh <= 0) return;

        float vw = getWidth();
        float vh = getHeight();
        minScale = Math.min(vw / dw, vh / dh);

        matrix.reset();
        matrix.postScale(minScale, minScale);
        matrix.postTranslate((vw - dw * minScale) / 2f, (vh - dh * minScale) / 2f);
        setImageMatrix(matrix);
    }

    private float getScale() {
        matrix.getValues(values);
        return values[Matrix.MSCALE_X];
    }

    private void clamp() {
        Drawable d = getDrawable();
        if (d == null) return;
        matrix.getValues(values);
        float scale = values[Matrix.MSCALE_X];
        float dw = d.getIntrinsicWidth() * scale;
        float dh = d.getIntrinsicHeight() * scale;
        float vw = getWidth();
        float vh = getHeight();

        float dx = values[Matrix.MTRANS_X];
        float dy = values[Matrix.MTRANS_Y];

        if (dw <= vw) {
            dx = (vw - dw) / 2f;
        } else {
            dx = Math.min(0f, Math.max(vw - dw, dx));
        }
        if (dh <= vh) {
            dy = (vh - dh) / 2f;
        } else {
            dy = Math.min(0f, Math.max(vh - dh, dy));
        }

        values[Matrix.MTRANS_X] = dx;
        values[Matrix.MTRANS_Y] = dy;
        matrix.setValues(values);
    }

    @Override
    public boolean onTouchEvent(MotionEvent event) {
        scaleDetector.onTouchEvent(event);
        gestureDetector.onTouchEvent(event);

        switch (event.getActionMasked()) {
            case MotionEvent.ACTION_DOWN:
                lastX = event.getX();
                lastY = event.getY();
                panning = getScale() > minScale * 1.01f;
                break;
            case MotionEvent.ACTION_POINTER_DOWN:
                panning = false;
                break;
            case MotionEvent.ACTION_MOVE:
                if (!scaleDetector.isInProgress() && panning) {
                    float dx = event.getX() - lastX;
                    float dy = event.getY() - lastY;
                    matrix.postTranslate(dx, dy);
                    clamp();
                    setImageMatrix(matrix);
                    lastX = event.getX();
                    lastY = event.getY();
                }
                break;
            case MotionEvent.ACTION_UP:
            case MotionEvent.ACTION_CANCEL:
                panning = false;
                break;
            default:
                break;
        }
        return true;
    }
}
