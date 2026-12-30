using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace LumenMtp
{
    public class DeviceInfo
    {
        public string id { get; set; }
        public string friendlyName { get; set; }
        public string manufacturer { get; set; }
        public List<string> storages { get; set; } = new List<string>();
    }

    public class FolderStat
    {
        public string path { get; set; }
        public int imageCount { get; set; }
        public int videoCount { get; set; }
        public Dictionary<string, int> byYear { get; set; } = new Dictionary<string, int>();
    }

    public class PhotoEntry
    {
        public string objectId { get; set; }
        public string folder { get; set; }
        public string filename { get; set; }
        public ulong size { get; set; }
        public string capturedAt { get; set; }
        public int year { get; set; }
        public int month { get; set; }
        public int priority { get; set; } // 10=Camera/Creative/DJI, 5=其他DCIM, 2=Pictures/WeiXin
    }

    class Program
    {
        static readonly HashSet<string> ImageExts = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
            { ".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif", ".avif", ".dng" };

        static readonly HashSet<string> VideoExts = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
            { ".mp4", ".mov", ".avi", ".mkv", ".3gp", ".m4v" };

        static readonly HashSet<string> SkipDirNames = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
            { "Screenshots", "ScreenRecorder", "Android", "MIUI", "Alipay", "WeixinWork", "taplus", "SoundRecorder", "Download" };

        static readonly Regex NameDateRe = new Regex(
            @"(?:^|[^\d])(20\d{2})[-_./]?(0[1-9]|1[0-2])[-_./]?(0[1-9]|[12]\d|3[01])(?:[_\-\sT]?([01]\d|2[0-3])[-_.:]?([0-5]\d)[-_.:]?([0-5]\d))?(?:[^\d]|$)",
            RegexOptions.Compiled);

        static readonly Regex EpochMsRe = new Regex(
            @"(?:mmexport|wx_camera_|Image_|heybox_|SAVE_)(\d{13})",
            RegexOptions.Compiled | RegexOptions.IgnoreCase);

        static readonly JsonSerializerOptions JsonOpts = new JsonSerializerOptions
        {
            WriteIndented = true,
            Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping
        };

        [STAThread]
        static int Main(string[] args)
        {
            Console.OutputEncoding = Encoding.UTF8;
            if (args.Length == 0)
            {
                Console.Error.WriteLine("Usage: lumen-mtp <list|inspect|pull> [options]");
                return 1;
            }

            try
            {
                string cmd = args[0].ToLowerInvariant();
                if (cmd == "list")
                {
                    var devices = ListDevices(true);
                    Console.WriteLine(JsonSerializer.Serialize(new { ok = true, devices }, JsonOpts));
                    return 0;
                }
                if (cmd == "inspect")
                {
                    string devId = GetArg(args, "--device");
                    var result = InspectDevice(devId);
                    Console.WriteLine(JsonSerializer.Serialize(result, JsonOpts));
                    return 0;
                }
                if (cmd == "pull")
                {
                    string devId = GetArg(args, "--device");
                    string yearArg = GetArg(args, "--year") ?? "auto";
                    string outDir = GetArg(args, "--out") ?? Path.Combine(Path.GetTempPath(), "lumenyear-usb-pull");
                    int maxCount = int.TryParse(GetArg(args, "--max"), out var m) && m > 0 ? m : 360;
                    bool includeWeixin = string.Equals(GetArg(args, "--include-weixin"), "true", StringComparison.OrdinalIgnoreCase);
                    var result = PullPhotos(devId, yearArg, outDir, maxCount, includeWeixin);
                    Console.WriteLine(JsonSerializer.Serialize(result, JsonOpts));
                    return 0;
                }
                Console.Error.WriteLine("Unknown command: " + cmd);
                return 1;
            }
            catch (Exception ex)
            {
                Console.WriteLine(JsonSerializer.Serialize(new { ok = false, error = ex.Message }, JsonOpts));
                return 1;
            }
        }

        static string GetArg(string[] args, string flag)
        {
            for (int i = 0; i < args.Length - 1; i++)
            {
                if (string.Equals(args[i], flag, StringComparison.OrdinalIgnoreCase))
                    return args[i + 1];
            }
            return null;
        }

        static IPortableDeviceManager CreateManager()
        {
            var type = Type.GetTypeFromCLSID(WpdKeys.CLSID_PortableDeviceManager);
            return (IPortableDeviceManager)Activator.CreateInstance(type);
        }

        static IPortableDevice OpenDevice(string deviceId)
        {
            var clientInfoType = Type.GetTypeFromCLSID(WpdKeys.CLSID_PortableDeviceValues);
            var clientInfo = (IPortableDeviceValues)Activator.CreateInstance(clientInfoType);
            var kName = WpdKeys.WPD_CLIENT_NAME;
            var kMaj = WpdKeys.WPD_CLIENT_MAJOR_VERSION;
            var kMin = WpdKeys.WPD_CLIENT_MINOR_VERSION;
            var kRev = WpdKeys.WPD_CLIENT_REVISION;
            clientInfo.SetStringValue(ref kName, "LumenYear");
            clientInfo.SetUnsignedIntegerValue(ref kMaj, 1);
            clientInfo.SetUnsignedIntegerValue(ref kMin, 0);
            clientInfo.SetUnsignedIntegerValue(ref kRev, 0);

            var devType = Type.GetTypeFromCLSID(WpdKeys.CLSID_PortableDeviceFTM);
            var device = (IPortableDevice)Activator.CreateInstance(devType);
            int hr = device.Open(deviceId, clientInfo);
            Marshal.ReleaseComObject(clientInfo);
            if (hr != 0)
            {
                Marshal.ReleaseComObject(device);
                throw new InvalidOperationException($"无法打开 USB 设备 (HRESULT=0x{hr:X8})，请确认手机已解锁并选择「传输文件」");
            }
            return device;
        }

        static string GetDeviceString(Func<char[], uint, (int hr, uint len)> caller)
        {
            uint len = 0;
            caller(null, 0);
            if (len == 0) len = 256;
            char[] buf = new char[len];
            var res = caller(buf, len);
            if (res.hr != 0) return "";
            return new string(buf).TrimEnd('\0');
        }

        static List<DeviceInfo> ListDevices(bool withStorages)
        {
            var mgr = CreateManager();
            var list = new List<DeviceInfo>();
            try
            {
                int hr1 = mgr.RefreshDeviceList();
                uint count = 0;
                mgr.GetDevices(null, ref count);
                if (count == 0) return list;

                IntPtr[] ptrs = new IntPtr[count];
                mgr.GetDevices(ptrs, ref count);
                for (int i = 0; i < count; i++)
                {
                    if (ptrs[i] == IntPtr.Zero) continue;
                    string id = Marshal.PtrToStringUni(ptrs[i]);
                    Marshal.FreeCoTaskMem(ptrs[i]);

                    uint fnLen = 0;
                    mgr.GetDeviceFriendlyName(id, null, ref fnLen);
                    string fn = "";
                    if (fnLen > 0)
                    {
                        var buf = new char[fnLen];
                        if (mgr.GetDeviceFriendlyName(id, buf, ref fnLen) == 0)
                            fn = new string(buf).TrimEnd('\0');
                    }

                    uint mLen = 0;
                    mgr.GetDeviceManufacturer(id, null, ref mLen);
                    string mf = "";
                    if (mLen > 0)
                    {
                        var buf = new char[mLen];
                        if (mgr.GetDeviceManufacturer(id, buf, ref mLen) == 0)
                            mf = new string(buf).TrimEnd('\0');
                    }

                    var info = new DeviceInfo { id = id, friendlyName = fn, manufacturer = mf };
                    if (withStorages)
                    {
                        try
                        {
                            var dev = OpenDevice(id);
                            try
                            {
                                dev.Content(out var content);
                                content.Properties(out var props);
                                var keys = CreateMetaKeyCollection(false);
                var dateKeys = CreateMetaKeyCollection(true);
                                foreach (var childId in EnumChildIds(content, WpdKeys.WPD_DEVICE_OBJECT_ID))
                                {
                                    var meta = ReadMeta(props, keys, childId);
                                    if (!string.IsNullOrEmpty(meta.name))
                                        info.storages.Add(meta.name);
                                }
                                Marshal.ReleaseComObject(dateKeys);
                Marshal.ReleaseComObject(keys);
                                Marshal.ReleaseComObject(props);
                                Marshal.ReleaseComObject(content);
                            }
                            finally
                            {
                                dev.Close();
                                Marshal.ReleaseComObject(dev);
                            }
                        }
                        catch (Exception ex)
                        {
                            Console.Error.WriteLine("[DEBUG] open/enum error: " + ex.Message);
                        }
                    }
                    list.Add(info);
                }
            }
            finally
            {
                Marshal.ReleaseComObject(mgr);
            }
            return list;
        }

        static IPortableDeviceKeyCollection CreateMetaKeyCollection(bool includeDates = true)
        {
            var t = Type.GetTypeFromCLSID(WpdKeys.CLSID_PortableDeviceKeyCollection);
            var keys = (IPortableDeviceKeyCollection)Activator.CreateInstance(t);
            var k1 = WpdKeys.WPD_OBJECT_NAME;
            var k3 = WpdKeys.WPD_OBJECT_CONTENT_TYPE;
            var k4 = WpdKeys.WPD_OBJECT_SIZE;
            keys.Add(ref k1);
            keys.Add(ref k3);
            keys.Add(ref k4);
            if (includeDates)
            {
                var k2 = WpdKeys.WPD_OBJECT_ORIGINAL_FILE_NAME;
                var k5 = WpdKeys.WPD_OBJECT_DATE_CREATED;
                var k6 = WpdKeys.WPD_OBJECT_DATE_MODIFIED;
                keys.Add(ref k2);
                keys.Add(ref k5);
                keys.Add(ref k6);
            }
            return keys;
        }

        struct ObjectMeta
        {
            public string objectId;
            public string name;
            public Guid contentType;
            public ulong size;
            public DateTime? date;
            public bool isFolder;
        }

        sealed class BulkCallback : IPortableDevicePropertiesBulkCallback
        {
            public readonly Dictionary<string, ObjectMeta> Results = new Dictionary<string, ObjectMeta>();
            public readonly System.Threading.ManualResetEventSlim Done = new System.Threading.ManualResetEventSlim(false);
            public int FinalHr = 0;

            public int OnStart(ref Guid pContext) => 0;

            public int OnProgress(ref Guid pContext, IPortableDeviceValuesCollection pResults)
            {
                if (pResults == null) return 0;
                pResults.GetCount(out var count);
                for (uint i = 0; i < count; i++)
                {
                    if (pResults.GetAt(i, out var vals) < 0 || vals == null) continue;
                    try
                    {
                        var meta = ExtractMetaFromValues(vals);
                        if (!string.IsNullOrEmpty(meta.objectId))
                            Results[meta.objectId] = meta;
                    }
                    finally
                    {
                        Marshal.ReleaseComObject(vals);
                    }
                }
                return 0;
            }

            public int OnEnd(ref Guid pContext, int hrStatus)
            {
                FinalHr = hrStatus;
                Done.Set();
                return 0;
            }
        }

        static readonly PROPERTYKEY WPD_OBJECT_ID_KEY = new PROPERTYKEY("ef6b490d-5cd8-437a-affc-da8b60ee4a3c", 2);

        static ObjectMeta ExtractMetaFromValues(IPortableDeviceValues vals)
        {
            var meta = new ObjectMeta { name = "", objectId = "" };
            var kId = WPD_OBJECT_ID_KEY;
            if (vals.GetStringValue(ref kId, out var oid) == 0 && !string.IsNullOrEmpty(oid))
                meta.objectId = oid;

            var kOrig = WpdKeys.WPD_OBJECT_ORIGINAL_FILE_NAME;
            var kName = WpdKeys.WPD_OBJECT_NAME;
            var kType = WpdKeys.WPD_OBJECT_CONTENT_TYPE;
            var kSize = WpdKeys.WPD_OBJECT_SIZE;
            if (vals.GetStringValue(ref kOrig, out var orig) == 0 && !string.IsNullOrEmpty(orig))
                meta.name = orig;
            else if (vals.GetStringValue(ref kName, out var nm) == 0 && !string.IsNullOrEmpty(nm))
                meta.name = nm;

            if (vals.GetGuidValue(ref kType, out var ct) == 0)
            {
                meta.contentType = ct;
                meta.isFolder = ct == WpdKeys.WPD_CONTENT_TYPE_FOLDER || ct == WpdKeys.WPD_CONTENT_TYPE_FUNCTIONAL_OBJECT;
            }
            if (vals.GetUnsignedLargeIntegerValue(ref kSize, out var sz) == 0)
                meta.size = sz;

            meta.date = PropVariantHelper.TryGetDate(vals, WpdKeys.WPD_OBJECT_DATE_CREATED)
                ?? PropVariantHelper.TryGetDate(vals, WpdKeys.WPD_OBJECT_DATE_MODIFIED);
            return meta;
        }

        /// <summary>尝试批量属性接口一次拉取数百对象元数据；若驱动不支持则回退为分批单对象读取</summary>
        static Dictionary<string, ObjectMeta> ReadMetaBulk(IPortableDeviceProperties props, IPortableDeviceKeyCollection keys, List<string> objectIds)
        {
            var all = new Dictionary<string, ObjectMeta>();
            if (objectIds.Count == 0) return all;

            var bulk = props as IPortableDevicePropertiesBulk;
            if (bulk != null && objectIds.Count >= 20)
            {
                try
                {
                    var idKey = WPD_OBJECT_ID_KEY;
                    keys.Add(ref idKey);
                    const int chunk = 200;
                    for (int offset = 0; offset < objectIds.Count; offset += chunk)
                    {
                        var slice = objectIds.Skip(offset).Take(chunk).ToList();
                        var pIds = (IPortableDevicePropVariantCollection)Activator.CreateInstance(
                            Type.GetTypeFromCLSID(WpdKeys.CLSID_PortableDevicePropVariantCollection));
                        foreach (var oid in slice)
                        {
                            var pv = PropVariantHelper.AllocStringPropVariant(oid);
                            try { pIds.Add(pv); }
                            finally { PropVariantHelper.FreePropVariant(pv); }
                        }
                        var cb = new BulkCallback();
                        int hrQ = bulk.QueueGetValuesByObjectList(pIds, keys, cb, out var ctx);
                        Marshal.ReleaseComObject(pIds);
                        if (hrQ < 0) throw new InvalidOperationException($"Queue bulk hr=0x{hrQ:X8}");
                        int hrS = bulk.Start(ref ctx);
                        if (hrS < 0) throw new InvalidOperationException($"Start bulk hr=0x{hrS:X8}");
                        cb.Done.Wait(TimeSpan.FromSeconds(15));
                        foreach (var kv in cb.Results) all[kv.Key] = kv.Value;
                    }
                    if (all.Count > 0) return all;
                }
                catch (Exception ex)
                {
                    Console.Error.WriteLine($"[MTP] Bulk 回退: {ex.Message}");
                }
            }

            foreach (var oid in objectIds)
            {
                var m = ReadMeta(props, keys, oid);
                m.objectId = oid;
                all[oid] = m;
            }
            return all;
        }

        static ObjectMeta ReadMeta(IPortableDeviceProperties props, IPortableDeviceKeyCollection keys, string objectId, bool debug = false)
        {
            var meta = new ObjectMeta { name = "" };
            int hrGv = props.GetValues(objectId, keys, out var vals);
            if (debug) Console.Error.WriteLine($"[DEBUG] GetValues({objectId}) hr=0x{hrGv:X8} vals={(vals != null)}");
            if (hrGv < 0 || vals == null)
                return meta;
            try
            {
                if (debug)
                {
                    vals.GetCount(out var cnt);
                    Console.Error.WriteLine($"[DEBUG]   vals count={cnt}");
                }
                var kOrig = WpdKeys.WPD_OBJECT_ORIGINAL_FILE_NAME;
                var kName = WpdKeys.WPD_OBJECT_NAME;
                var kType = WpdKeys.WPD_OBJECT_CONTENT_TYPE;
                var kSize = WpdKeys.WPD_OBJECT_SIZE;
                int hrOrig = vals.GetStringValue(ref kOrig, out var orig);
                int hrName = vals.GetStringValue(ref kName, out var nm);
                if (hrOrig == 0 && !string.IsNullOrEmpty(orig))
                    meta.name = orig;
                else if (hrName == 0 && !string.IsNullOrEmpty(nm))
                    meta.name = nm;

                int hrType = vals.GetGuidValue(ref kType, out var ct);
                if (hrType == 0)
                {
                    meta.contentType = ct;
                    meta.isFolder = ct == WpdKeys.WPD_CONTENT_TYPE_FOLDER || ct == WpdKeys.WPD_CONTENT_TYPE_FUNCTIONAL_OBJECT;
                }
                if (debug) Console.Error.WriteLine($"[DEBUG]   hrOrig=0x{hrOrig:X8}({orig}) hrName=0x{hrName:X8}({nm}) hrType=0x{hrType:X8}({ct})");
                if (vals.GetUnsignedLargeIntegerValue(ref kSize, out var sz) == 0)
                    meta.size = sz;

                meta.date = PropVariantHelper.TryGetDate(vals, WpdKeys.WPD_OBJECT_DATE_CREATED)
                    ?? PropVariantHelper.TryGetDate(vals, WpdKeys.WPD_OBJECT_DATE_MODIFIED);
            }
            finally
            {
                Marshal.ReleaseComObject(vals);
            }
            return meta;
        }

        static List<string> EnumChildIds(IPortableDeviceContent content, string parentId)
        {
            var result = new List<string>();
            if (content.EnumObjects(0, parentId, null, out var enumIds) < 0 || enumIds == null)
                return result;
            try
            {
                const uint batchSize = 200;
                string[] ids = new string[batchSize];
                while (true)
                {
                    uint fetched = 0;
                    int hr = enumIds.Next(batchSize, ids, ref fetched);
                    if (fetched == 0) break;
                    for (int i = 0; i < fetched; i++)
                    {
                        if (!string.IsNullOrEmpty(ids[i]))
                            result.Add(ids[i]);
                    }
                    if (hr != 0 || fetched < batchSize) break;
                }
            }
            finally
            {
                Marshal.ReleaseComObject(enumIds);
            }
            return result;
        }

        static DateTime? ParseDateFallback(string filename, DateTime? wpdDate)
        {
            var m = NameDateRe.Match(filename);
            if (m.Success)
            {
                int y = int.Parse(m.Groups[1].Value);
                int mo = int.Parse(m.Groups[2].Value);
                int d = int.Parse(m.Groups[3].Value);
                int h = m.Groups[4].Success ? int.Parse(m.Groups[4].Value) : 12;
                int mi = m.Groups[5].Success ? int.Parse(m.Groups[5].Value) : 0;
                int s = m.Groups[6].Success ? int.Parse(m.Groups[6].Value) : 0;
                try { return new DateTime(y, mo, d, h, mi, s); } catch { }
            }
            var m2 = EpochMsRe.Match(filename);
            if (m2.Success && long.TryParse(m2.Groups[1].Value, out var ms) && ms > 1400000000000L && ms < 2100000000000L)
            {
                return DateTimeOffset.FromUnixTimeMilliseconds(ms).LocalDateTime;
            }
            return wpdDate;
        }

        static object InspectDevice(string deviceId)
        {
            var devices = ListDevices(false);
            if (devices.Count == 0) throw new InvalidOperationException("未检测到任何已连接 MTP/PTP 手机设备");
            var chosen = string.IsNullOrEmpty(deviceId)
                ? devices[0]
                : devices.FirstOrDefault(d => d.id == deviceId) ?? devices[0];

            var stats = new List<FolderStat>();
            int screenshotCount = 0;

            var dev = OpenDevice(chosen.id);
            try
            {
                int hrC = dev.Content(out var content);
                int hrP = content.Properties(out var props);
                var keys = CreateMetaKeyCollection(false);
                var dateKeys = CreateMetaKeyCollection(true);

                var storages = EnumChildIds(content, WpdKeys.WPD_DEVICE_OBJECT_ID);
                Console.Error.WriteLine($"[INSPECT] storages={storages.Count}");
                foreach (var storageId in storages)
                {
                    var sMeta = ReadMeta(props, keys, storageId);
                    var roots = EnumChildIds(content, storageId);
                    foreach (var rootId in roots)
                    {
                        var rMeta = ReadMeta(props, keys, rootId);
                        if (!rMeta.isFolder) continue;
                        if (!rMeta.name.Equals("DCIM", StringComparison.OrdinalIgnoreCase) &&
                            !rMeta.name.Equals("Pictures", StringComparison.OrdinalIgnoreCase))
                            continue;

                        foreach (var subId in EnumChildIds(content, rootId))
                        {
                            var subMeta = ReadMeta(props, keys, subId);
                            if (!subMeta.isFolder) continue;
                            if (subMeta.name.StartsWith(".")) continue;
                                // 仅在跳过 WeiXin 且排除已知大噪声目录时极速枚举
                                if (subMeta.name.Equals("WeiXin", StringComparison.OrdinalIgnoreCase)) continue;
                            if (SkipDirNames.Contains(subMeta.name)) continue;

                            var fs = new FolderStat { path = $"{rMeta.name}/{subMeta.name}" };
                            var children = EnumChildIds(content, subId);
                            Console.Error.WriteLine($"[INSPECT] {fs.path} ({children.Count} 项)...");
                            var metaMap = ReadMetaBulk(props, keys, children);
                            foreach (var cid in children)
                            {
                                if (!metaMap.TryGetValue(cid, out var cm)) continue;
                                if (cm.isFolder) continue;
                                var ext = Path.GetExtension(cm.name);
                                if (ImageExts.Contains(ext))
                                {
                                    fs.imageCount++;
                                    var dt = ParseDateFallback(cm.name, cm.date);
                                    if (!dt.HasValue && fs.imageCount <= 15)
                                    {
                                        var dm = ReadMeta(props, dateKeys, cid);
                                        dt = dm.date;
                                    }
                                    string yk = dt.HasValue ? dt.Value.Year.ToString() : "unknown";
                                    fs.byYear[yk] = fs.byYear.TryGetValue(yk, out var c) ? c + 1 : 1;
                                }
                                else if (VideoExts.Contains(ext))
                                {
                                    fs.videoCount++;
                                }
                            }
                            if (fs.imageCount > 0 || fs.videoCount > 0)
                                stats.Add(fs);
                        }
                    }
                }
                Console.Error.WriteLine($"[INSPECT] DCIM/Camera etc. reading complete, generating JSON");
                Marshal.ReleaseComObject(dateKeys);
                Marshal.ReleaseComObject(keys);
                Marshal.ReleaseComObject(props);
                Marshal.ReleaseComObject(content);
            }
            finally
            {
                dev.Close();
                Marshal.ReleaseComObject(dev);
            }

            return new
            {
                ok = true,
                device = chosen.friendlyName,
                deviceId = chosen.id,
                screenshotCount,
                folders = stats.OrderByDescending(f => f.imageCount).ToList()
            };
        }

        static object PullPhotos(string deviceId, string yearArg, string outDir, int maxCount, bool includeWeixin)
        {
            var devices = ListDevices(false);
            if (devices.Count == 0) throw new InvalidOperationException("未检测到任何已连接 MTP/PTP 手机设备");
            var chosen = string.IsNullOrEmpty(deviceId)
                ? devices[0]
                : devices.FirstOrDefault(d => d.id == deviceId) ?? devices[0];

            var photosOut = Path.Combine(outDir, "photos");
            Directory.CreateDirectory(photosOut);

            var allPhotos = new List<PhotoEntry>();
            int screenshotCount = 0;

            var dev = OpenDevice(chosen.id);
            try
            {
                dev.Content(out var content);
                content.Properties(out var props);
                content.Transfer(out var resources);
                var keys = CreateMetaKeyCollection(false);
                var dateKeys = CreateMetaKeyCollection(true);

                Console.Error.WriteLine($"[MTP] 已连接: {chosen.friendlyName}");

                foreach (var storageId in EnumChildIds(content, WpdKeys.WPD_DEVICE_OBJECT_ID))
                {
                    foreach (var rootId in EnumChildIds(content, storageId))
                    {
                        var rMeta = ReadMeta(props, keys, rootId);
                        if (!rMeta.isFolder) continue;
                        bool isDcim = rMeta.name.Equals("DCIM", StringComparison.OrdinalIgnoreCase);
                        bool isPics = rMeta.name.Equals("Pictures", StringComparison.OrdinalIgnoreCase);
                        if (!isDcim && !isPics) continue;

                        foreach (var subId in EnumChildIds(content, rootId))
                        {
                            var subMeta = ReadMeta(props, keys, subId);
                            if (!subMeta.isFolder)
                            {
                                var fExt = Path.GetExtension(subMeta.name);
                                if (isDcim && !subMeta.name.StartsWith(".") && ImageExts.Contains(fExt))
                                {
                                    var dt = ParseDateFallback(subMeta.name, subMeta.date);
                                    allPhotos.Add(new PhotoEntry
                                    {
                                        objectId = subId,
                                        folder = rMeta.name,
                                        filename = subMeta.name,
                                        size = subMeta.size,
                                        capturedAt = dt?.ToString("o"),
                                        year = dt?.Year ?? 0,
                                        month = dt?.Month ?? 0,
                                        priority = 5
                                    });
                                }
                                continue;
                            }

                            if (subMeta.name.StartsWith(".")) continue;
                            if (subMeta.name.Equals("Screenshots", StringComparison.OrdinalIgnoreCase))
                            {
                                screenshotCount = EnumChildIds(content, subId).Count;
                                continue;
                            }
                            if (SkipDirNames.Contains(subMeta.name)) continue;
                            if (subMeta.name.Equals("WeiXin", StringComparison.OrdinalIgnoreCase) && !includeWeixin) continue;
                            if (isPics && !includeWeixin &&
                                !subMeta.name.Equals("RearDisplay", StringComparison.OrdinalIgnoreCase) &&
                                !subMeta.name.Equals("抖音图片", StringComparison.OrdinalIgnoreCase))
                                continue;

                            int priority =
                                (isDcim && (subMeta.name.Equals("Camera", StringComparison.OrdinalIgnoreCase) ||
                                            subMeta.name.Equals("Creative", StringComparison.OrdinalIgnoreCase) ||
                                            subMeta.name.StartsWith("DJI", StringComparison.OrdinalIgnoreCase))) ? 10 :
                                isDcim ? 6 : 3;

                            var children = EnumChildIds(content, subId);
                            Console.Error.WriteLine($"[MTP] 扫描 {rMeta.name}/{subMeta.name} ({children.Count} 项)...");
                            var metaMap = ReadMetaBulk(props, keys, children);
                            foreach (var cid in children)
                            {
                                if (!metaMap.TryGetValue(cid, out var cm)) continue;
                                if (cm.isFolder || cm.name.StartsWith(".")) continue;
                                var ext = Path.GetExtension(cm.name);
                                if (!ImageExts.Contains(ext)) continue;
                                // 跳过极小缓存 (< 15KB)
                                if (cm.size > 0 && cm.size < 15360) continue;

                                var dt = ParseDateFallback(cm.name, cm.date);
                                if (!dt.HasValue && allPhotos.Count < 80)
                                {
                                    var dm = ReadMeta(props, dateKeys, cid);
                                    dt = dm.date;
                                }
                                allPhotos.Add(new PhotoEntry
                                {
                                    objectId = cid,
                                    folder = $"{rMeta.name}/{subMeta.name}",
                                    filename = cm.name,
                                    size = cm.size,
                                    capturedAt = dt?.ToString("o"),
                                    year = dt?.Year ?? 0,
                                    month = dt?.Month ?? 0,
                                    priority = priority
                                });
                            }
                        }
                    }
                }

                // 决定目标年份
                int? targetYear = null;
                if (int.TryParse(yearArg, out var explicitYear))
                {
                    targetYear = explicitYear;
                }
                else if (string.Equals(yearArg, "auto", StringComparison.OrdinalIgnoreCase))
                {
                    var yGroup = allPhotos
                        .Where(p => p.year >= 2000 && p.year <= 2100)
                        .GroupBy(p => p.year)
                        .OrderByDescending(g => g.Count())
                        .ThenByDescending(g => g.Key)
                        .FirstOrDefault();
                    if (yGroup != null) targetYear = yGroup.Key;
                }

                var scoped = targetYear.HasValue
                    ? allPhotos.Where(p => p.year == targetYear.Value).ToList()
                    : allPhotos.ToList();

                // 按 12 个月均衡分层抽样（优先主摄 Camera/Creative/DJI）
                List<PhotoEntry> selected;
                if (scoped.Count <= maxCount)
                {
                    selected = scoped;
                }
                else
                {
                    selected = new List<PhotoEntry>();
                    var byMonth = scoped.GroupBy(p => p.month >= 1 && p.month <= 12 ? p.month : 0)
                        .OrderBy(g => g.Key)
                        .ToList();
                    int baseQuota = Math.Max(1, maxCount / Math.Max(1, byMonth.Count));
                    var leftover = new List<PhotoEntry>();

                    foreach (var g in byMonth)
                    {
                        var sorted = g
                            .OrderByDescending(p => p.priority)
                            .ThenBy(p => p.capturedAt ?? p.filename)
                            .ToList();
                        int take = Math.Min(sorted.Count, baseQuota);
                        double step = sorted.Count > take ? (double)sorted.Count / take : 1.0;
                        var pickedSet = new HashSet<int>();
                        for (int i = 0; i < take; i++)
                        {
                            int idx = Math.Min(sorted.Count - 1, (int)Math.Floor(i * step));
                            if (pickedSet.Add(idx)) selected.Add(sorted[idx]);
                        }
                        for (int i = 0; i < sorted.Count; i++)
                        {
                            if (!pickedSet.Contains(i)) leftover.Add(sorted[i]);
                        }
                    }

                    if (selected.Count < maxCount && leftover.Count > 0)
                    {
                        var extra = leftover
                            .OrderByDescending(p => p.priority)
                            .ThenBy(p => p.capturedAt ?? p.filename)
                            .Take(maxCount - selected.Count);
                        selected.AddRange(extra);
                    }
                }

                Console.Error.WriteLine($"[MTP] 目标年份 {(targetYear?.ToString() ?? "ALL")} 共 {scoped.Count} 张照片（截图 {screenshotCount} 张），开始提取 {selected.Count} 张...");

                int pulled = 0;
                int failed = 0;
                var resKey = WpdKeys.WPD_RESOURCE_DEFAULT;
                byte[] buffer = new byte[256 * 1024];

                foreach (var entry in selected)
                {
                    try
                    {
                        uint optBuf = 0;
                        int hr = resources.GetStream(entry.objectId, ref resKey, 0 /* STGM_READ */, ref optBuf, out var comStream);
                        if (hr != 0 || comStream == null) { failed++; continue; }

                        string safeName = SanitizeFileName(entry.filename);
                        string destPath = Path.Combine(photosOut, safeName);
                        if (File.Exists(destPath))
                            destPath = Path.Combine(photosOut, $"{Path.GetFileNameWithoutExtension(safeName)}_{pulled}{Path.GetExtension(safeName)}");

                        try
                        {
                            using var fs = new FileStream(destPath, FileMode.Create, FileAccess.Write, FileShare.None);
                            IntPtr bytesReadPtr = Marshal.AllocCoTaskMem(sizeof(int));
                            try
                            {
                                while (true)
                                {
                                    comStream.Read(buffer, buffer.Length, bytesReadPtr);
                                    int read = Marshal.ReadInt32(bytesReadPtr);
                                    if (read <= 0) break;
                                    fs.Write(buffer, 0, read);
                                }
                            }
                            finally
                            {
                                Marshal.FreeCoTaskMem(bytesReadPtr);
                            }
                        }
                        finally
                        {
                            Marshal.ReleaseComObject(comStream);
                        }

                        if (!string.IsNullOrEmpty(entry.capturedAt) && DateTime.TryParse(entry.capturedAt, out var dt))
                        {
                            try { File.SetLastWriteTime(destPath, dt); } catch { }
                        }

                        pulled++;
                        if (pulled % 20 == 0 || pulled == selected.Count)
                            Console.Error.WriteLine($"[MTP] 已提取 {pulled}/{selected.Count}");
                    }
                    catch
                    {
                        failed++;
                    }
                }

                // 写入全量时间分布清单供上层报告展示真实总规模
                var manifest = new
                {
                    device = chosen.friendlyName,
                    year = targetYear?.ToString() ?? "ALL",
                    totalDevicePhotos = allPhotos.Count,
                    totalYearPhotos = scoped.Count,
                    pulledCount = pulled,
                    failedCount = failed,
                    screenshotCount,
                    monthlyCounts = scoped
                        .Where(p => p.month >= 1 && p.month <= 12)
                        .GroupBy(p => p.month)
                        .OrderBy(g => g.Key)
                        .ToDictionary(g => g.Key.ToString(), g => g.Count()),
                    folders = scoped
                        .GroupBy(p => p.folder)
                        .OrderByDescending(g => g.Count())
                        .ToDictionary(g => g.Key, g => g.Count())
                };
                File.WriteAllText(
                    Path.Combine(outDir, "mtp-manifest.json"),
                    JsonSerializer.Serialize(manifest, JsonOpts),
                    Encoding.UTF8);

                Marshal.ReleaseComObject(dateKeys);
                Marshal.ReleaseComObject(keys);
                Marshal.ReleaseComObject(resources);
                Marshal.ReleaseComObject(props);
                Marshal.ReleaseComObject(content);

                return new
                {
                    ok = true,
                    device = chosen.friendlyName,
                    year = targetYear?.ToString() ?? "ALL",
                    photosDir = photosOut,
                    totalDevicePhotos = allPhotos.Count,
                    totalYearPhotos = scoped.Count,
                    pulledCount = pulled,
                    failedCount = failed,
                    screenshotCount,
                    manifestPath = Path.Combine(outDir, "mtp-manifest.json")
                };
            }
            finally
            {
                dev.Close();
                Marshal.ReleaseComObject(dev);
            }
        }

        static string SanitizeFileName(string name)
        {
            foreach (char c in Path.GetInvalidFileNameChars())
                name = name.Replace(c, '_');
            return name;
        }
    }
}
