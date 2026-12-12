// Economy preview only: stand-ins for a rewarded video and a store purchase.
// Nothing is loaded from an ad network and no money changes hands. The Unity
// build replaces these with the ad mediation SDK and Google Play Billing.
import { $, esc } from './ui';

const modal = $('modal');

function open(html: string): void {
  modal.innerHTML = `<div class="box">${html}</div>`;
  modal.hidden = false;
}
function close(): void {
  modal.hidden = true;
  modal.innerHTML = '';
}
export const modalOpen = (): boolean => !modal.hidden;

/**
 * A rewarded "video": a card with a countdown. The reward is named up front;
 * closing early is always allowed and simply gives no reward.
 */
export function fakeAd(reward: string, seconds: number): Promise<boolean> {
  return new Promise((done) => {
    let left = seconds;
    open(`<p class="tag">Ad preview · no real ad is shown</p>
      <div class="fakead"><b>Your ad here</b><span id="ad-left">${left}</span></div>
      <p>Reward: <b>${esc(reward)}</b></p>
      <div class="row"><button id="ad-claim" class="primary" disabled>Claim reward</button><button id="ad-close">Close (no reward)</button></div>`);
    const claim = $('ad-claim') as HTMLButtonElement;
    const timer = setInterval(() => {
      left -= 1;
      $('ad-left').textContent = left > 0 ? String(left) : '✓';
      if (left <= 0) { clearInterval(timer); claim.disabled = false; }
    }, 1000);
    const finish = (ok: boolean): void => { clearInterval(timer); close(); done(ok); };
    claim.onclick = () => finish(true);
    $('ad-close').onclick = () => finish(false);
  });
}

/** A store purchase sheet. Preview: says plainly that nothing is charged. */
export function fakePurchase(name: string, price: string, desc = ''): Promise<boolean> {
  return new Promise((done) => {
    open(`<p class="tag">Purchase preview · no money is charged</p>
      <h3>${esc(name)}</h3>${desc ? `<p>${esc(desc)}</p>` : ''}
      <p class="price">${esc(price)}</p>
      <div class="row"><button id="buy-ok" class="primary">Buy (preview)</button><button id="buy-no">Cancel</button></div>`);
    $('buy-ok').onclick = () => { close(); done(true); };
    $('buy-no').onclick = () => { close(); done(false); };
  });
}
