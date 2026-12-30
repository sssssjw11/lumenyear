using System;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;

namespace LumenMtp
{
    [StructLayout(LayoutKind.Sequential)]
    public struct PROPERTYKEY
    {
        public Guid fmtid;
        public uint pid;

        public PROPERTYKEY(string guid, uint pid)
        {
            this.fmtid = new Guid(guid);
            this.pid = pid;
        }
    }

    public static class WpdKeys
    {
        // CLSIDs
        public static readonly Guid CLSID_PortableDeviceManager = new Guid("0af10cec-2ecd-4b92-9581-34f6ae0637f3");
        public static readonly Guid CLSID_PortableDeviceFTM = new Guid("f7c0039a-4762-488a-b4b3-760ef9a1ba9b");
        public static readonly Guid CLSID_PortableDeviceValues = new Guid("0c15d503-d017-47ce-9016-7b3f978721cc");
        public static readonly Guid CLSID_PortableDeviceKeyCollection = new Guid("de2d022d-2480-43be-97f0-d1fa2cf98f4f");
        public static readonly Guid CLSID_PortableDevicePropVariantCollection = new Guid("08a99e2f-6d6d-4b80-af5a-baf2bcbe4cb9");

        // Content Type GUIDs
        public static readonly Guid WPD_CONTENT_TYPE_FOLDER = new Guid("27e2e392-a111-48e0-ab0c-e17705a05f85");
        public static readonly Guid WPD_CONTENT_TYPE_FUNCTIONAL_OBJECT = new Guid("99ed0160-17ff-4c44-9d98-1d7a6f941921");

        // Object Property Keys (WPD_OBJECT_PROPERTIES_V1 = EF6B490D-5CD8-437A-AFFC-DA8B60EE4A3C)
        public static readonly PROPERTYKEY WPD_OBJECT_NAME = new PROPERTYKEY("ef6b490d-5cd8-437a-affc-da8b60ee4a3c", 4);
        public static readonly PROPERTYKEY WPD_OBJECT_CONTENT_TYPE = new PROPERTYKEY("ef6b490d-5cd8-437a-affc-da8b60ee4a3c", 7);
        public static readonly PROPERTYKEY WPD_OBJECT_SIZE = new PROPERTYKEY("ef6b490d-5cd8-437a-affc-da8b60ee4a3c", 11);
        public static readonly PROPERTYKEY WPD_OBJECT_ORIGINAL_FILE_NAME = new PROPERTYKEY("ef6b490d-5cd8-437a-affc-da8b60ee4a3c", 12);
        public static readonly PROPERTYKEY WPD_OBJECT_DATE_CREATED = new PROPERTYKEY("ef6b490d-5cd8-437a-affc-da8b60ee4a3c", 18);
        public static readonly PROPERTYKEY WPD_OBJECT_DATE_MODIFIED = new PROPERTYKEY("ef6b490d-5cd8-437a-affc-da8b60ee4a3c", 19);

        // Resources
        public static readonly PROPERTYKEY WPD_RESOURCE_DEFAULT = new PROPERTYKEY("e81e79be-34f0-41bf-b53f-f1a06ae87842", 0);

        // Client info keys (WPD_CLIENT_INFO_V1 = 204D9F0C-2292-4080-9F42-40664E70F859)
        public static readonly PROPERTYKEY WPD_CLIENT_NAME = new PROPERTYKEY("204d9f0c-2292-4080-9f42-40664e70f859", 2);
        public static readonly PROPERTYKEY WPD_CLIENT_MAJOR_VERSION = new PROPERTYKEY("204d9f0c-2292-4080-9f42-40664e70f859", 3);
        public static readonly PROPERTYKEY WPD_CLIENT_MINOR_VERSION = new PROPERTYKEY("204d9f0c-2292-4080-9f42-40664e70f859", 4);
        public static readonly PROPERTYKEY WPD_CLIENT_REVISION = new PROPERTYKEY("204d9f0c-2292-4080-9f42-40664e70f859", 5);

        public const string WPD_DEVICE_OBJECT_ID = "DEVICE";
    }

    [ComImport, Guid("a1567595-4c2f-4574-a6fa-ecef917b9a40"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    public interface IPortableDeviceManager
    {
        [PreserveSig]
        int GetDevices([In, Out, MarshalAs(UnmanagedType.LPArray)] IntPtr[] pPnPDeviceIDs, [In, Out] ref uint pcPnPDeviceIDs);

        [PreserveSig]
        int RefreshDeviceList();

        [PreserveSig]
        int GetDeviceFriendlyName(
            [In, MarshalAs(UnmanagedType.LPWStr)] string pszPnPDeviceID,
            [In, Out, MarshalAs(UnmanagedType.LPArray)] char[] pDeviceFriendlyName,
            [In, Out] ref uint pcchDeviceFriendlyName);

        [PreserveSig]
        int GetDeviceDescription(
            [In, MarshalAs(UnmanagedType.LPWStr)] string pszPnPDeviceID,
            [In, Out, MarshalAs(UnmanagedType.LPArray)] char[] pDeviceDescription,
            [In, Out] ref uint pcchDeviceDescription);

        [PreserveSig]
        int GetDeviceManufacturer(
            [In, MarshalAs(UnmanagedType.LPWStr)] string pszPnPDeviceID,
            [In, Out, MarshalAs(UnmanagedType.LPArray)] char[] pDeviceManufacturer,
            [In, Out] ref uint pcchDeviceManufacturer);

        [PreserveSig]
        int GetDeviceProperty(
            [In, MarshalAs(UnmanagedType.LPWStr)] string pszPnPDeviceID,
            [In, MarshalAs(UnmanagedType.LPWStr)] string pszDevicePropertyName,
            IntPtr pData,
            ref uint pcbData,
            ref uint pdwType);

        [PreserveSig]
        int GetPrivateDevices([In, Out, MarshalAs(UnmanagedType.LPArray)] IntPtr[] pPnPDeviceIDs, [In, Out] ref uint pcPnPDeviceIDs);
    }

    [ComImport, Guid("625e2df8-6392-4cf0-9ad1-3cfa5f17775c"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    public interface IPortableDevice
    {
        [PreserveSig]
        int Open([In, MarshalAs(UnmanagedType.LPWStr)] string pszPnPDeviceID, [In] IPortableDeviceValues pClientInfo);

        [PreserveSig]
        int SendCommand([In] uint dwFlags, [In] IPortableDeviceValues pParameters, [Out] out IPortableDeviceValues ppResults);

        [PreserveSig]
        int Content([Out] out IPortableDeviceContent ppContent);

        [PreserveSig]
        int Capabilities([Out] out IntPtr ppCapabilities);

        [PreserveSig]
        int Cancel();

        [PreserveSig]
        int Close();
    }

    [ComImport, Guid("6a96ed84-7c73-4480-9938-bf5af477d426"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    public interface IPortableDeviceContent
    {
        [PreserveSig]
        int EnumObjects(
            [In] uint dwFlags,
            [In, MarshalAs(UnmanagedType.LPWStr)] string pszParentObjectID,
            [In] IPortableDeviceValues pFilter,
            [Out] out IEnumPortableDeviceObjectIDs ppenum);

        [PreserveSig]
        int Properties([Out] out IPortableDeviceProperties ppProperties);

        [PreserveSig]
        int Transfer([Out] out IPortableDeviceResources ppResources);
    }

    [ComImport, Guid("10ece955-cf41-4728-bfa0-41eedf1bbf19"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    public interface IEnumPortableDeviceObjectIDs
    {
        [PreserveSig]
        int Next(
            [In] uint cObjects,
            [Out, MarshalAs(UnmanagedType.LPArray, ArraySubType = UnmanagedType.LPWStr, SizeParamIndex = 0)] string[] pObjIDs,
            [In, Out] ref uint pcFetched);

        [PreserveSig]
        int Skip([In] uint cObjects);

        [PreserveSig]
        int Reset();

        [PreserveSig]
        int Clone([Out] out IEnumPortableDeviceObjectIDs ppenum);

        [PreserveSig]
        int Cancel();
    }

    [ComImport, Guid("7f6d695c-03df-4439-a809-59266beee3a6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    public interface IPortableDeviceProperties
    {
        [PreserveSig]
        int GetSupportedProperties(
            [In, MarshalAs(UnmanagedType.LPWStr)] string pszObjectID,
            [Out] out IPortableDeviceKeyCollection ppKeys);

        [PreserveSig]
        int GetPropertyAttributes(
            [In, MarshalAs(UnmanagedType.LPWStr)] string pszObjectID,
            [In] ref PROPERTYKEY Key,
            [Out] out IPortableDeviceValues ppAttributes);

        [PreserveSig]
        int GetValues(
            [In, MarshalAs(UnmanagedType.LPWStr)] string pszObjectID,
            [In] IPortableDeviceKeyCollection pKeys,
            [Out] out IPortableDeviceValues ppValues);
    }

    [ComImport, Guid("fd8878ac-d841-4d17-891c-e6829cdb6934"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    public interface IPortableDeviceResources
    {
        [PreserveSig]
        int GetSupportedResources(
            [In, MarshalAs(UnmanagedType.LPWStr)] string pszObjectID,
            [Out] out IPortableDeviceKeyCollection ppKeys);

        [PreserveSig]
        int GetResourceAttributes(
            [In, MarshalAs(UnmanagedType.LPWStr)] string pszObjectID,
            [In] ref PROPERTYKEY Key,
            [Out] out IPortableDeviceValues ppResourceAttributes);

        [PreserveSig]
        int GetStream(
            [In, MarshalAs(UnmanagedType.LPWStr)] string pszObjectID,
            [In] ref PROPERTYKEY Key,
            [In] uint dwMode,
            [In, Out] ref uint pdwOptimalBufferSize,
            [Out] out IStream ppStream);
    }

    [ComImport, Guid("dada2357-e0ad-492e-98db-dd61c53ba353"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    public interface IPortableDeviceKeyCollection
    {
        [PreserveSig]
        int GetCount([Out] out uint pcElems);

        [PreserveSig]
        int GetAt([In] uint dwIndex, [Out] out PROPERTYKEY pKey);

        [PreserveSig]
        int Add([In] ref PROPERTYKEY Key);

        [PreserveSig]
        int Clear();

        [PreserveSig]
        int RemoveAt([In] uint dwIndex);
    }

    [ComImport, Guid("6848f6f2-3155-4f86-b6f5-263eeeab3143"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    public interface IPortableDeviceValues
    {
        [PreserveSig] int GetCount(out uint pcelt);
        [PreserveSig] int GetAt(uint index, out PROPERTYKEY pKey, IntPtr pValue);
        [PreserveSig] int SetValue(ref PROPERTYKEY key, IntPtr pValue);
        [PreserveSig] int GetValue(ref PROPERTYKEY key, IntPtr pValue);
        [PreserveSig] int SetStringValue(ref PROPERTYKEY key, [MarshalAs(UnmanagedType.LPWStr)] string Value);
        [PreserveSig] int GetStringValue(ref PROPERTYKEY key, [MarshalAs(UnmanagedType.LPWStr)] out string pValue);
        [PreserveSig] int SetUnsignedIntegerValue(ref PROPERTYKEY key, uint Value);
        [PreserveSig] int GetUnsignedIntegerValue(ref PROPERTYKEY key, out uint pValue);
        [PreserveSig] int SetSignedIntegerValue(ref PROPERTYKEY key, int Value);
        [PreserveSig] int GetSignedIntegerValue(ref PROPERTYKEY key, out int pValue);
        [PreserveSig] int SetUnsignedLargeIntegerValue(ref PROPERTYKEY key, ulong Value);
        [PreserveSig] int GetUnsignedLargeIntegerValue(ref PROPERTYKEY key, out ulong pValue);
        [PreserveSig] int SetSignedLargeIntegerValue(ref PROPERTYKEY key, long Value);
        [PreserveSig] int GetSignedLargeIntegerValue(ref PROPERTYKEY key, out long pValue);
        [PreserveSig] int SetFloatValue(ref PROPERTYKEY key, float Value);
        [PreserveSig] int GetFloatValue(ref PROPERTYKEY key, out float pValue);
        [PreserveSig] int SetErrorValue(ref PROPERTYKEY key, int Value);
        [PreserveSig] int GetErrorValue(ref PROPERTYKEY key, out int pValue);
        [PreserveSig] int SetKeyValue(ref PROPERTYKEY key, ref PROPERTYKEY Value);
        [PreserveSig] int GetKeyValue(ref PROPERTYKEY key, out PROPERTYKEY pValue);
        [PreserveSig] int SetBoolValue(ref PROPERTYKEY key, int Value);
        [PreserveSig] int GetBoolValue(ref PROPERTYKEY key, out int pValue);
        [PreserveSig] int SetIUnknownValue(ref PROPERTYKEY key, [MarshalAs(UnmanagedType.IUnknown)] object pValue);
        [PreserveSig] int GetIUnknownValue(ref PROPERTYKEY key, [MarshalAs(UnmanagedType.IUnknown)] out object ppValue);
        [PreserveSig] int SetGuidValue(ref PROPERTYKEY key, ref Guid Value);
        [PreserveSig] int GetGuidValue(ref PROPERTYKEY key, out Guid pValue);
    }

    [ComImport, Guid("89b2e422-4f1b-4316-bcef-a44afea83eb3"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    public interface IPortableDevicePropVariantCollection
    {
        [PreserveSig] int GetCount(out uint pcElems);
        [PreserveSig] int GetAt(uint dwIndex, IntPtr pValue);
        [PreserveSig] int Add(IntPtr pValue);
        [PreserveSig] int GetType(out ushort pvt);
        [PreserveSig] int ChangeType(ushort vt);
        [PreserveSig] int Clear();
        [PreserveSig] int RemoveAt(uint dwIndex);
    }

    [ComImport, Guid("6e3f2d79-4e07-48c4-8208-d8c2e5af4a99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    public interface IPortableDeviceValuesCollection
    {
        [PreserveSig] int GetCount(out uint pcElems);
        [PreserveSig] int GetAt(uint dwIndex, out IPortableDeviceValues ppValues);
        [PreserveSig] int Add(IPortableDeviceValues pValues);
        [PreserveSig] int Clear();
        [PreserveSig] int RemoveAt(uint dwIndex);
    }

    [ComImport, Guid("9deacb80-11e8-40e3-a9f3-f557986a7845"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    public interface IPortableDevicePropertiesBulkCallback
    {
        [PreserveSig] int OnStart(ref Guid pContext);
        [PreserveSig] int OnProgress(ref Guid pContext, IPortableDeviceValuesCollection pResults);
        [PreserveSig] int OnEnd(ref Guid pContext, int hrStatus);
    }

    [ComImport, Guid("482b05c0-4056-44ed-9e0f-5e23b009da93"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    public interface IPortableDevicePropertiesBulk
    {
        [PreserveSig]
        int QueueGetValuesByObjectList(
            IPortableDevicePropVariantCollection pObjectIDs,
            IPortableDeviceKeyCollection pKeys,
            IPortableDevicePropertiesBulkCallback pCallback,
            out Guid pContext);

        [PreserveSig]
        int QueueGetValuesByObjectFormat(
            ref Guid pguidObjectFormat,
            [MarshalAs(UnmanagedType.LPWStr)] string pszParentObjectID,
            uint dwDepth,
            IPortableDeviceKeyCollection pKeys,
            IPortableDevicePropertiesBulkCallback pCallback,
            out Guid pContext);

        [PreserveSig]
        int QueueSetValuesByObjectList(
            IPortableDeviceValuesCollection pObjectValues,
            IPortableDevicePropertiesBulkCallback pCallback,
            out Guid pContext);

        [PreserveSig]
        int Cancel(ref Guid pContext);

        [PreserveSig]
        int Start(ref Guid pContext);
    }

    public static class PropVariantHelper
    {
        [DllImport("ole32.dll")]
        private static extern int PropVariantClear(IntPtr pvar);

        public static IntPtr AllocStringPropVariant(string value)
        {
            IntPtr pv = Marshal.AllocCoTaskMem(24);
            for (int i = 0; i < 24; i++) Marshal.WriteByte(pv, i, 0);
            Marshal.WriteInt16(pv, 0, 31); // VT_LPWSTR
            Marshal.WriteIntPtr(pv, 8, Marshal.StringToCoTaskMemUni(value));
            return pv;
        }

        public static void FreePropVariant(IntPtr pv)
        {
            try { PropVariantClear(pv); } catch { }
            Marshal.FreeCoTaskMem(pv);
        }

        /// <summary>尝试通过 GetValue 读取 VT_DATE(7) 或 VT_FILETIME(64) 或 VT_LPWSTR(31) 为 DateTime</summary>
        public static DateTime? TryGetDate(IPortableDeviceValues values, PROPERTYKEY key)
        {
            IntPtr pv = Marshal.AllocCoTaskMem(24);
            try
            {
                for (int i = 0; i < 24; i++) Marshal.WriteByte(pv, i, 0);
                int hr = values.GetValue(ref key, pv);
                if (hr != 0) return null;
                ushort vt = (ushort)Marshal.ReadInt16(pv, 0);
                if (vt == 7) // VT_DATE
                {
                    double oa = BitConverter.Int64BitsToDouble(Marshal.ReadInt64(pv, 8));
                    if (oa > 30000 && oa < 80000) return DateTime.FromOADate(oa);
                }
                else if (vt == 64) // VT_FILETIME
                {
                    long ft = Marshal.ReadInt64(pv, 8);
                    if (ft > 0) return DateTime.FromFileTime(ft);
                }
                else if (vt == 31 || vt == 8) // VT_LPWSTR / VT_BSTR
                {
                    IntPtr ptr = Marshal.ReadIntPtr(pv, 8);
                    if (ptr != IntPtr.Zero)
                    {
                        string s = Marshal.PtrToStringUni(ptr);
                        if (DateTime.TryParse(s, out var parsed)) return parsed;
                    }
                }
                return null;
            }
            catch
            {
                return null;
            }
            finally
            {
                try { PropVariantClear(pv); } catch { }
                Marshal.FreeCoTaskMem(pv);
            }
        }
    }
}
