/** 横向きのスマホ（低くて、横に広い）では、遊びのパネルを右に寄せる。まん中だと、見たいものがかくれるので */
export const SIDE_PANEL = '[@media(max-height:559px)_and_(min-width:600px)]:mr-0 [@media(max-height:559px)_and_(min-width:600px)]:ml-auto [@media(max-height:559px)_and_(min-width:600px)]:w-[min(320px,45vw)]'
/** いま右に寄せているか（上のクラスと同じ境目）。カメラは、のこった左がわに合わせる */
export const panelAtSide = () => window.innerHeight < 560 && window.innerWidth >= 600
/** 右に寄せたパネルの、画面の右はしからの幅（すきまもふくむ） */
export const sidePanelPx = () => Math.min(320, window.innerWidth * 0.45) + 24
