import { useApp } from '../app/ctx';
import { openModal, toast } from '../app/ui';
import { PHOTOS } from '../components/Background';
import { Mh } from '../components/common';
import { Ic } from '../components/Icon';
import { THEMES } from '../lib/themes';

export const openBgPicker = () => openModal((close) => <BgPicker close={close} />, { wide: true });
function BgPicker({ close }: { close: () => void }) {
  const { store, set } = useApp();
  const pick = (key: string) => { store.saveSet({ theme: key, mode: 'auto', accent: '' }); toast(`${THEMES[key].n} background on`, 'pos'); };
  const photos = Object.entries(THEMES).filter(([, t]) => t.photo);
  return <>
    <Mh title="Background" close={close} />
    <div className="bgpick">{photos.map(([k, t]) => <button key={k} className={'bgopt ' + (set.theme === k ? 'on' : '')} onClick={() => pick(k)} aria-pressed={set.theme === k}>
      <span className="bgimg" style={{ backgroundImage: `url(${PHOTOS[t.photo!][0]})` }} /><b>{t.n}</b>{set.theme === k && <Ic k="checkc" />}</button>)}
      <button className={'bgopt ' + (!THEMES[set.theme]?.photo ? 'on' : '')} onClick={() => pick('midnight')}><span className="bgimg plain" /><b>No photo (Midnight Blue)</b></button></div>
    <p className="mute" style={{ fontSize: 13 }}>More colour themes are in Settings › Themes. Turn on Reduce motion there to keep the background still.</p>
  </>;
}
