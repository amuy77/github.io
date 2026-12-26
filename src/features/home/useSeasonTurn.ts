import { useEffect, useRef, type RefObject } from 'react'
import type { ShopScene } from './shop3d/shopScene'
import { noteTopic, topicSoon } from './talkPace'
import { markSeason, seasonTurned, type SeasonNews } from './fourSeasons'

/**
 * 島の季節が変わったら（花壇の植えかえ・桜・紅葉）、LaRa が 1 回だけ教える（お店側のホームと LaRa Club で同じ）。
 * ほかの知らせと間をあけて、LaRa の手があいているときに。花壇の話は、花壇が画面に見えているとき
 */
export function useSeasonTurn(sceneRef: RefObject<ShopScene | null>, opts: { who: 'shop' | 'club'; day: string; busy: () => boolean; /** 花壇に、花がひとつは咲いているか（まだ芽だけなら、花壇の話はしない） */ bloom: () => boolean; onNews: (news: SeasonNews, scene: ShopScene) => void }) {
  const optsRef = useRef(opts)
  useEffect(() => { optsRef.current = opts })
  const { who, day } = opts
  useEffect(() => {
    const news = seasonTurned(who, day)
    if (!news) return
    const id = window.setInterval(() => {
      const scene = sceneRef.current
      if (!scene || document.hidden || optsRef.current.busy() || topicSoon()) return
      if (news !== 'blossom' && news !== 'red' && !(optsRef.current.bloom() && scene.gardenInView())) return
      window.clearInterval(id)
      noteTopic()
      markSeason(who, news)
      optsRef.current.onNews(news, scene)
    }, 1000)
    return () => window.clearInterval(id)
  }, [who, day, sceneRef])
}
