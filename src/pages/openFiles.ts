import { UNIVERSAL_PATH, navigate } from '../utils/route';

let waiting: File[] = [];

/** Opens files that arrived outside the Universal page: the home drop zone or the OS. */
export function openInUniversal(files: File[]): void {
  waiting = files;
  navigate(UNIVERSAL_PATH);
}

export function takeWaitingFiles(): File[] {
  const files = waiting;
  waiting = [];
  return files;
}

interface LaunchParams {
  files: readonly FileSystemFileHandle[];
}

/** "Open with" on a computer where the app is installed. */
export function handleLaunchFiles(): void {
  const queue = (
    window as { launchQueue?: { setConsumer(fn: (params: LaunchParams) => void): void } }
  ).launchQueue;
  queue?.setConsumer((params) => {
    if (!params.files.length) return;
    void Promise.all(params.files.map((handle) => handle.getFile())).then(openInUniversal);
  });
}
