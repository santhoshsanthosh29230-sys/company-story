import { useState, type ChangeEvent } from 'react';

interface DataInputPanelProps {
  onLoadJson: (rawText: string) => void;
  onResetSample: () => void;
  isUsingCustomData: boolean;
  onClose: () => void;
}

export function DataInputPanel({
  onLoadJson,
  onResetSample,
  isUsingCustomData,
  onClose,
}: DataInputPanelProps) {
  const [text, setText] = useState('');

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      onLoadJson(content);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <section className="input-panel" aria-labelledby="upload-heading">
      <h2 id="upload-heading">Load your own filings JSON</h2>
      <p>
        Upload a <code>.json</code> file or paste JSON below. Everything runs locally in your
        browser — no data leaves your device.
      </p>

      <label htmlFor="json-paste-input" className="sr-only">
        Paste filings JSON
      </label>
      <textarea
        id="json-paste-input"
        className="input-textarea"
        placeholder='{ "company": "Example Pvt Ltd", "filings": [ ... ] }'
        value={text}
        onChange={(e) => setText(e.target.value)}
        spellCheck={false}
      />

      <div className="input-controls">
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => onLoadJson(text)}
        >
          Analyse pasted JSON
        </button>

        <label className="file-input-label">
          Upload .json file
          <input
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
          />
        </label>

        {isUsingCustomData && (
          <button type="button" className="btn" onClick={onResetSample}>
            Back to sample
          </button>
        )}

        <button type="button" className="btn btn-link" onClick={onClose}>
          Close
        </button>
      </div>
    </section>
  );
}
