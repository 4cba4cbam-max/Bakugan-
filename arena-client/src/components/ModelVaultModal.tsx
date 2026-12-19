import React, { useState } from 'react';
import { Upload, X, RotateCcw } from 'lucide-react';
import { BAKUGAN_SPECIES, ELEMENT_COLORS } from '../shared/catalog.ts';
import { modelVault } from '../game/BakuganModels.ts';

interface Props {
  open: boolean;
  onClose: () => void;
  onModelsUpdated: () => void;
}

export const ModelVaultModal: React.FC<Props> = ({ open, onClose, onModelsUpdated }) => {
  const [, setVersion] = useState(0);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  if (!open) return null;

  const handleUpload = async (
    speciesId: string,
    kind: 'closed' | 'opened',
    file?: File,
  ) => {
    if (!file) return;
    try {
      setStatusMsg(`Parsing ${file.name}...`);
      await modelVault.registerCustomFile(speciesId, kind, file);
      setVersion((v) => v + 1);
      onModelsUpdated();
      setStatusMsg(`Loaded custom ${kind} GLB/GLTF: ${file.name}`);
    } catch (err) {
      setStatusMsg(
        `Failed to parse ${file.name}. Ensure valid .glb or self-contained .gltf.`,
      );
      console.error(err);
    }
  };

  const handleReset = (speciesId: string, kind: 'closed' | 'opened') => {
    modelVault.clearCustomSlot(speciesId, kind);
    setVersion((v) => v + 1);
    onModelsUpdated();
    setStatusMsg('Restored built-in articulated 3D rig.');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl bg-[#0c1220] border border-slate-700/80 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div>
            <h2 className="text-lg font-display font-bold text-white">
              3D Model Vault (GLB / GLTF)
            </h2>
            <p className="text-xs text-slate-400">
              Upload custom closed Bakugan ball and opened monster .glb/.gltf models to replace the built-in articulated rigs.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            aria-label="Close model vault"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {statusMsg && (
          <div className="px-5 py-2.5 bg-sky-950/50 border-b border-sky-800/40 text-xs text-sky-200">
            {statusMsg}
          </div>
        )}

        <div className="flex-1 overflow-y-auto custom-scroll p-5 space-y-3">
          {Object.values(BAKUGAN_SPECIES).map((sp) => {
            const slot = modelVault.getSlotInfo(sp.id);
            const pal = ELEMENT_COLORS[sp.element];
            return (
              <div
                key={sp.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-slate-900/75 border border-slate-800"
              >
                <div>
                  <div className="flex items-center gap-2 text-sm font-display font-semibold text-white">
                    <span>{sp.name}</span>
                    <span className="text-xs font-normal" style={{ color: pal.glow }}>
                      {sp.element} · {sp.baseGPower}G
                    </span>
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    Closed: {slot.closedName ?? 'Built-in Mechanical Sphere'} · Opened: {slot.openedName ?? 'Built-in Articulated Rig'}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer border border-slate-700 min-h-[38px]">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Ball GLB</span>
                    <input
                      type="file"
                      accept=".glb,.gltf"
                      className="hidden"
                      onChange={(e) => handleUpload(sp.id, 'closed', e.target.files?.[0])}
                    />
                  </label>
                  {slot.closedName && (
                    <button
                      type="button"
                      onClick={() => handleReset(sp.id, 'closed')}
                      className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700"
                      title="Restore built-in ball"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}

                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-sky-600/20 hover:bg-sky-600/35 text-xs font-medium text-sky-200 cursor-pointer border border-sky-500/40 min-h-[38px]">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Monster GLB</span>
                    <input
                      type="file"
                      accept=".glb,.gltf"
                      className="hidden"
                      onChange={(e) => handleUpload(sp.id, 'opened', e.target.files?.[0])}
                    />
                  </label>
                  {slot.openedName && (
                    <button
                      type="button"
                      onClick={() => handleReset(sp.id, 'opened')}
                      className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700"
                      title="Restore built-in monster"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
