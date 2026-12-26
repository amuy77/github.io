/**
 * 画面の文をパターン（正規表現）で探すときは、これで包む。
 * 画面の文には、折ってよいところに見えない印（U+200B）、数と単位の間に折れない空白（U+00A0）が入っている（src/lib/phrases.ts）。
 * 文字で探す getByText('…') はそのままでよいが、パターンは生の文字と比べるので、印があると合わない。
 * 「出ていないこと」を見るテストでは、とくに包み忘れない（印のせいで、出ていても見落としてしまう）
 */
export const loose = (re: RegExp) => new RegExp(re.source.replace(/[\u2026\u3000-\u9fff\uff01-\uff60]/g, '$&\\u200b?').replace(/ /g, '[ \\u00a0]'), re.flags)

/** 画面から読んだ文を、せりふの表の文とくらべられる形に（見えない印をとる・折れない空白をふつうの空白に） */
export const plain = (text: string | null | undefined) => (text ?? '').replace(/\u200b/g, '').replace(/\u00a0/g, ' ')
