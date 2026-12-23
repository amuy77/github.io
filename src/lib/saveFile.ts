/**
 * 絵やファイルを端末に保存する。スマホは「共有」を開く（iPhone は、そこから「画像を保存」「"ファイル"に保存」や、コンビニのプリントのアプリへ）。
 * 共有できない端末（パソコンなど）は、ファイルとして保存する。やめたときは 'cancel'
 */
export async function saveFile(blob: Blob, filename: string): Promise<'shared' | 'saved' | 'cancel'> {
  const file = new File([blob], filename, { type: blob.type })
  if (navigator.maxTouchPoints > 0 && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return 'shared'
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancel'
      // 共有が開けなかったら、ふつうの保存へ
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = filename; a.rel = 'noopener'
  document.body.appendChild(a); a.click(); a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return 'saved'
}
