'use client';

import { useRef, useState } from 'react';
import { Camera, CheckCircle2, FileText, QrCode, Upload } from 'lucide-react';
import { AuthGate } from '@/components/AuthGate';
import { apiFetch, getActiveHouseholdId, getToken } from '@/lib/api';

const PRESET_BARCODES = [
  { code: '8901262010016', label: 'Amul Milk' },
  { code: '8901058851234', label: 'Maggi' },
  { code: '8901719110016', label: 'Parle-G' },
  { code: '8901725123456', label: 'Aashirvaad Atta' },
];

const SAMPLE_RECEIPT = `BIGBASKET INSTANT MART
Amul Milk 1L 64.00
Fresh Tomatoes 1.5kg 48.00
Parle-G Gold 2 pack 20.00
Tata Salt 1kg 28.00
TOTAL 160.00`;

export default function ScanPage() {
  const [authed] = useState(() => (typeof window !== 'undefined' ? !!getToken() : true));
  const [barcode, setBarcode] = useState('8901262010016');
  const [lookupResult, setLookupResult] = useState<any>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [store, setStore] = useState('BigBasket');
  const [rawText, setRawText] = useState(SAMPLE_RECEIPT);
  const [file, setFile] = useState<File | null>(null);
  const [importResult, setImportResult] = useState<any>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!authed) return <AuthGate onSuccess={() => window.location.reload()} />;

  async function lookupBarcode(codeToLookup = barcode) {
    setBusy(true);
    setMessage(null);
    try {
      const hh = getActiveHouseholdId();
      const res = await apiFetch(
        `/import/barcode/${encodeURIComponent(codeToLookup)}${hh ? `?householdId=${hh}` : ''}`,
      );
      setLookupResult(res);
    } catch (err) {
      setMessage((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function startCameraScan() {
    setMessage(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => undefined);
        }
      }, 50);

      const BarcodeDetectorCtor = (window as any).BarcodeDetector;
      if (BarcodeDetectorCtor) {
        const detector = new BarcodeDetectorCtor({
          formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'],
        });
        const interval = setInterval(async () => {
          if (!videoRef.current || videoRef.current.readyState < 2) return;
          try {
            const codes = await detector.detect(videoRef.current);
            if (codes.length > 0) {
              const detected = codes[0].rawValue;
              setBarcode(detected);
              clearInterval(interval);
              stream.getTracks().forEach((t) => t.stop());
              setCameraActive(false);
              lookupBarcode(detected);
            }
          } catch {
            // ignore frame detection error
          }
        }, 500);
      } else {
        setMessage('Live BarcodeDetector API unavailable in this browser; enter code manually or pick a sample.');
      }
    } catch {
      setMessage('Camera permission unavailable — enter or click a sample barcode below.');
    }
  }

  async function stockScannedItem() {
    if (!lookupResult) return;
    const hh = getActiveHouseholdId();
    let itemId = lookupResult.existingItemId;
    if (!itemId) {
      const created = await apiFetch<any>('/inventory/items', {
        method: 'POST',
        body: JSON.stringify({
          householdId: hh,
          name: lookupResult.name,
          barcode: lookupResult.barcode,
          defaultUnit: lookupResult.unit || 'PIECE',
          category: lookupResult.category,
          preferredAisle: lookupResult.preferredAisle,
        }),
      });
      itemId = created.id;
    }

    await apiFetch('/inventory/lots', {
      method: 'POST',
      body: JSON.stringify({
        itemId,
        qty: lookupResult.defaultQty || 1,
        unit: lookupResult.unit || 'PIECE',
        expiryAt: new Date(Date.now() + 14 * 86400000).toISOString(),
        notes: `Barcode scan (${lookupResult.barcode})`,
      }),
    });
    setMessage(`Stocked ${lookupResult.name} into Pantry!`);
  }

  async function addScannedToList() {
    if (!lookupResult) return;
    const hh = getActiveHouseholdId();
    const list = await apiFetch<any>(`/list/current${hh ? `?householdId=${hh}` : ''}`);
    await apiFetch(`/list/${list.id}/add`, {
      method: 'POST',
      body: JSON.stringify({
        itemId: lookupResult.existingItemId || undefined,
        customText: lookupResult.existingItemId ? undefined : lookupResult.name,
        qty: lookupResult.defaultQty || 1,
        unit: lookupResult.unit || 'PIECE',
        source: 'manual',
      }),
    });
    setMessage(`Added ${lookupResult.name} to Grocery List!`);
  }

  async function submitReceipt(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const hh = getActiveHouseholdId();
      const form = new FormData();
      if (hh) form.append('householdId', hh);
      form.append('store', store);
      if (rawText.trim()) form.append('rawText', rawText);
      if (file) form.append('file', file);

      const res = await apiFetch('/import/receipt', {
        method: 'POST',
        body: form,
      });
      setImportResult(res);
      setMessage(`Imported ${res.imported} items into Pantry & Price History (${res.engine})!`);
    } catch (err) {
      setMessage((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Barcode Scanner &amp; Receipt OCR</h1>
        <p className="text-sm text-slate-500">
          Scan EAN/UPC barcodes or parse store receipts via FastAPI OCR/NER to stock pantry lots &amp; price history.
        </p>
      </div>

      {message && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Barcode Card */}
        <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-slate-900 flex items-center gap-2">
              <QrCode className="w-4 h-4 text-emerald-600" /> Barcode Lookup
            </h2>
            <button
              type="button"
              onClick={startCameraScan}
              className="px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-medium inline-flex items-center gap-1.5"
            >
              <Camera className="w-3.5 h-3.5" /> Camera Scan
            </button>
          </div>

          {cameraActive && (
            <video ref={videoRef} className="w-full rounded-xl bg-black aspect-video object-cover" />
          )}

          <div className="flex gap-2">
            <input
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              placeholder="Enter EAN / UPC barcode"
              className="flex-1 px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => lookupBarcode(barcode)}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
            >
              Lookup
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {PRESET_BARCODES.map((p) => (
              <button
                key={p.code}
                type="button"
                onClick={() => {
                  setBarcode(p.code);
                  lookupBarcode(p.code);
                }}
                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs"
              >
                {p.label} ({p.code.slice(-4)})
              </button>
            ))}
          </div>

          {lookupResult && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-start justify-between">
                <div>
                  <div className="font-semibold text-slate-900">{lookupResult.name}</div>
                  <div className="text-xs text-slate-500">
                    {lookupResult.category} • {lookupResult.preferredAisle} • Source: {lookupResult.source}
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-xs font-medium">
                  {lookupResult.defaultQty || 1} {lookupResult.unit}
                </span>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={stockScannedItem}
                  className="flex-1 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
                >
                  + Stock in Pantry
                </button>
                <button
                  type="button"
                  onClick={addScannedToList}
                  className="flex-1 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-semibold"
                >
                  + Add to Grocery List
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Receipt OCR Card */}
        <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <h2 className="font-semibold text-slate-900 flex items-center gap-2">
            <FileText className="w-4 h-4 text-emerald-600" /> Receipt OCR &amp; Auto-Stock
          </h2>

          <form onSubmit={submitReceipt} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Store Name</label>
              <input
                value={store}
                onChange={(e) => setStore(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Upload Receipt Image or .txt (optional)
              </label>
              <label className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 cursor-pointer text-xs text-slate-600">
                <Upload className="w-4 h-4 text-slate-400" />
                <span>{file ? file.name : 'Choose PNG, JPG, or TXT receipt...'}</span>
                <input
                  type="file"
                  accept="image/*,.txt,.csv"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                  className="hidden"
                />
              </label>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Or Paste Receipt Lines (Item Qty Unit Price)
              </label>
              <textarea
                rows={5}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-mono"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
            >
              {busy ? 'Parsing Receipt...' : 'Parse Receipt & Create Inventory Lots'}
            </button>
          </form>

          {importResult && (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xs font-semibold text-slate-700 mb-2">
                Imported {importResult.imported} items from {importResult.store}
              </div>
              <ul className="space-y-1 text-xs text-slate-600">
                {importResult.items.map((it: any, idx: number) => (
                  <li key={idx} className="flex justify-between">
                    <span>
                      {it.name} ({it.qty} {it.unit})
                    </span>
                    <span className="font-medium">₹{it.price}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
