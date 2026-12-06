'use client';

import { useRef, useState } from 'react';
import { Button, Input, TaskProgress } from '@/components/ds';
import './video-uploader.css';

/* Real upload bytes only: the percentage comes from the browser's upload events. */
function putWithProgress(url, file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error('Upload failed'));
    xhr.onerror = () => reject(new Error('Upload failed'));
    xhr.send(file);
  });
}

/* Polls the owner status route (which reconciles with Mux). Returns the final record,
   { status: 'processing' } when the window ends, or { status: 'unauthorized' }. */
async function pollReady(id, attempts = 80) {
  for (let i = 0; i < attempts; i += 1) {
    await new Promise((r) => setTimeout(r, 3000));
    const res = await fetch(`/api/learning/videos/${id}`);
    if (res.status === 401 || res.status === 403) return { id, status: 'unauthorized' };
    if (res.ok) {
      const { video } = await res.json();
      if (video.status === 'ready' || video.status === 'errored') return video;
    }
  }
  return { id, status: 'processing' };
}

const BASE = [
  { id: 'create', label: 'Create upload session', status: 'pending' },
  { id: 'upload', label: 'Upload file', status: 'pending' },
  { id: 'process', label: 'Process video', status: 'pending' },
  { id: 'ready', label: 'Ready', status: 'pending' },
];

/**
 * Title + file -> Mux direct upload -> poll until ready, shown as a TaskProgress checklist
 * built only from what the app observes: the create request, the upload's byte events and
 * the status route. Processing shows no percentage (Mux reports none here). When the
 * polling window ends first the task reads "Still processing", never complete.
 */
export function VideoUploader({ onUploaded }) {
  const [title, setTitle] = useState('');
  const [file, setFile] = useState(null);
  const [steps, setSteps] = useState(null);
  const [task, setTask] = useState(null); // null | running | completed | failed | timed_out | unauthorized
  const [note, setNote] = useState(null);
  const [error, setError] = useState(null);
  const inputRef = useRef(null);

  const busy = task === 'running';
  const mark = (id, patch) =>
    setSteps((list) => (list || BASE).map((s) => (s.id === id ? { ...s, ...patch } : s)));

  const reset = () => {
    setTitle('');
    setFile(null);
    setSteps(null);
    setTask(null);
    setNote(null);
    setError(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  const start = async () => {
    if (!file) {
      setError('Choose a video file first.');
      return;
    }
    setError(null);
    setNote(null);
    setTask('running');
    setSteps(
      BASE.map((s) => (s.id === 'create' ? { ...s, status: 'running', startedAt: Date.now() } : s)),
    );
    let current = 'create';
    try {
      const res = await fetch('/api/learning/videos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: title.trim() || file.name }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401 || res.status === 403) {
        setTask('unauthorized');
        return;
      }
      if (!res.ok) throw new Error(data.error || 'Could not start the upload');
      mark('create', { status: 'completed', completedAt: Date.now() });

      current = 'upload';
      mark('upload', { status: 'running', startedAt: Date.now(), description: '0% uploaded' });
      await putWithProgress(data.uploadUrl, file, (pct) =>
        mark('upload', { description: `${pct}% uploaded` }),
      );
      mark('upload', { status: 'completed', completedAt: Date.now(), description: null });

      current = 'process';
      mark('process', { status: 'running', startedAt: Date.now() });
      const video = await pollReady(data.video.id);
      if (video.status === 'ready') {
        mark('process', { status: 'completed', completedAt: Date.now() });
        mark('ready', { status: 'completed' });
        setTask('completed');
        onUploaded?.(video);
        setTimeout(reset, 2500);
      } else if (video.status === 'errored') {
        mark('process', { status: 'failed', completedAt: Date.now(), error: 'Processing failed.' });
        setTask('failed');
        onUploaded?.(video);
      } else if (video.status === 'unauthorized') {
        setTask('unauthorized');
      } else {
        // The window ended before Mux finished: not a failure and not done.
        setTask('timed_out');
        setNote('Still processing. The video appears in your library when Mux finishes.');
        onUploaded?.(video);
      }
    } catch (e) {
      mark(current, { status: 'failed', completedAt: Date.now(), error: e.message || 'Failed' });
      setTask('failed');
    }
  };

  return (
    <div className="lvu-uploader">
      <Input
        type="text"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Video title"
        disabled={busy}
      />
      <input
        ref={inputRef}
        type="file"
        accept="video/*"
        aria-label="Select a video file to upload"
        disabled={busy}
        onChange={(e) => setFile(e.target.files?.[0] || null)}
        className="lvu-file"
      />

      {steps ? (
        <TaskProgress
          title="Video upload"
          steps={steps}
          status={task || undefined}
          note={note}
          onRetry={task === 'failed' ? start : undefined}
        />
      ) : null}

      <div className="lvu-actions">
        <Button
          variant="primary"
          size="sm"
          onClick={start}
          loading={busy}
          disabled={!file || task === 'timed_out'}
          icon="bi-cloud-arrow-up"
        >
          {busy ? 'Uploading' : 'Upload video'}
        </Button>
        {task === 'timed_out' || task === 'failed' || task === 'unauthorized' ? (
          <button type="button" className="lvu-reset" onClick={reset}>
            Upload another
          </button>
        ) : null}
        {error ? <span className="lvu-error">{error}</span> : null}
      </div>
    </div>
  );
}
