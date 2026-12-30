package io.github.lumenyear.app;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
import android.util.Base64;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

/**
 * 原生 Android MediaStore 相册批量读取插件
 * 支持一键读取指定年份手机相册元数据与压缩预览图，零云端上传
 */
@CapacitorPlugin(
    name = "LumenGallery",
    permissions = {
        @Permission(
            alias = "photos",
            strings = {
                Manifest.permission.READ_MEDIA_IMAGES,
                Manifest.permission.READ_EXTERNAL_STORAGE,
                Manifest.permission.ACCESS_MEDIA_LOCATION
            }
        )
    }
)
public class LumenGalleryPlugin extends Plugin {

    @PluginMethod
    public void getPhotosByYear(PluginCall call) {
        if (!hasGalleryPermission()) {
            requestPermissionForAlias("photos", call, "photosPermsCallback");
            return;
        }
        readGallery(call);
    }

    @PermissionCallback
    private void photosPermsCallback(PluginCall call) {
        if (!hasGalleryPermission()) {
            JSObject denied = new JSObject();
            denied.put("permissionDenied", true);
            denied.put("photos", new JSArray());
            call.resolve(denied);
            return;
        }
        readGallery(call);
    }

    private boolean hasGalleryPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return getPermissionState("photos") == PermissionState.GRANTED;
        }
        return getPermissionState("photos") == PermissionState.GRANTED;
    }

    private void readGallery(PluginCall call) {
        Integer yearFilter = call.getInt("year");
        int limit = call.getInt("limit", 240);

        getBridge().execute(() -> {
            JSArray list = new JSArray();
            ContentResolver resolver = getContext().getContentResolver();
            Uri collection = MediaStore.Images.Media.EXTERNAL_CONTENT_URI;

            String[] projection = new String[]{
                MediaStore.Images.Media._ID,
                MediaStore.Images.Media.DISPLAY_NAME,
                MediaStore.Images.Media.DATE_TAKEN,
                MediaStore.Images.Media.DATE_MODIFIED,
                MediaStore.Images.Media.WIDTH,
                MediaStore.Images.Media.HEIGHT
            };

            String sortOrder = MediaStore.Images.Media.DATE_TAKEN + " DESC";
            SimpleDateFormat isoFmt = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US);
            isoFmt.setTimeZone(TimeZone.getTimeZone("UTC"));

            try (Cursor cursor = resolver.query(collection, projection, null, null, sortOrder)) {
                if (cursor != null) {
                    int idCol = cursor.getColumnIndexOrThrow(MediaStore.Images.Media._ID);
                    int nameCol = cursor.getColumnIndexOrThrow(MediaStore.Images.Media.DISPLAY_NAME);
                    int takenCol = cursor.getColumnIndexOrThrow(MediaStore.Images.Media.DATE_TAKEN);
                    int modCol = cursor.getColumnIndexOrThrow(MediaStore.Images.Media.DATE_MODIFIED);
                    int wCol = cursor.getColumnIndexOrThrow(MediaStore.Images.Media.WIDTH);
                    int hCol = cursor.getColumnIndexOrThrow(MediaStore.Images.Media.HEIGHT);

                    while (cursor.moveToNext() && list.length() < limit) {
                        long id = cursor.getLong(idCol);
                        String name = cursor.getString(nameCol);
                        long dateMs = cursor.getLong(takenCol);
                        if (dateMs <= 0) {
                            dateMs = cursor.getLong(modCol) * 1000L;
                        }
                        Date date = new Date(dateMs);
                        if (yearFilter != null) {
                            java.util.Calendar cal = java.util.Calendar.getInstance();
                            cal.setTime(date);
                            if (cal.get(java.util.Calendar.YEAR) != yearFilter) {
                                continue;
                            }
                        }

                        Uri contentUri = ContentUris.withAppendedId(collection, id);
                        String previewDataUrl = loadScaledDataUrl(resolver, contentUri, 720, 78);
                        if (previewDataUrl == null) continue;

                        JSObject exif = new JSObject();
                        exif.put("capturedAt", isoFmt.format(date));
                        exif.put("width", cursor.getInt(wCol));
                        exif.put("height", cursor.getInt(hCol));
                        exif.put("hasCameraExif", false);

                        JSObject item = new JSObject();
                        item.put("id", "ms-" + id);
                        item.put("filename", name != null ? name : ("IMG_" + id + ".jpg"));
                        item.put("previewDataUrl", previewDataUrl);
                        item.put("thumbDataUrl", previewDataUrl);
                        item.put("exif", exif);
                        list.put(item);
                    }
                }
            } catch (Exception e) {
                call.reject("读取手机相册失败: " + e.getMessage());
                return;
            }

            JSObject result = new JSObject();
            result.put("permissionDenied", false);
            result.put("photos", list);
            call.resolve(result);
        });
    }

    private String loadScaledDataUrl(ContentResolver resolver, Uri uri, int maxEdge, int quality) {
        try {
            BitmapFactory.Options bounds = new BitmapFactory.Options();
            bounds.inJustDecodeBounds = true;
            try (InputStream is = resolver.openInputStream(uri)) {
                if (is == null) return null;
                BitmapFactory.decodeStream(is, null, bounds);
            }
            int sample = 1;
            int longest = Math.max(bounds.outWidth, bounds.outHeight);
            while (longest / sample > maxEdge * 2) {
                sample *= 2;
            }
            BitmapFactory.Options opts = new BitmapFactory.Options();
            opts.inSampleSize = sample;
            Bitmap bmp;
            try (InputStream is = resolver.openInputStream(uri)) {
                if (is == null) return null;
                bmp = BitmapFactory.decodeStream(is, null, opts);
            }
            if (bmp == null) return null;

            float scale = Math.min(1f, (float) maxEdge / Math.max(1, Math.max(bmp.getWidth(), bmp.getHeight())));
            Bitmap scaled = scale < 1f
                ? Bitmap.createScaledBitmap(bmp, Math.round(bmp.getWidth() * scale), Math.round(bmp.getHeight() * scale), true)
                : bmp;

            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            scaled.compress(Bitmap.CompressFormat.JPEG, quality, baos);
            byte[] bytes = baos.toByteArray();
            if (scaled != bmp) scaled.recycle();
            bmp.recycle();
            return "data:image/jpeg;base64," + Base64.encodeToString(bytes, Base64.NO_WRAP);
        } catch (Exception ignored) {
            return null;
        }
    }
}
