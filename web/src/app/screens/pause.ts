// Pause (over the frozen run): Resume, Restart, Calibrate (Tilt), Settings,
// Quit, and a reminder of the controls of the device in use.
import { btn, esc } from '../../ui';
import { register } from '../router';
import { app, deviceNow } from '../state';
import { controlNames } from './common';

register('pause', {
  layer: 'run',
  music: 'menu',
  render() {
    const n = controlNames(deviceNow());
    const tilt = app.controls.state.steering === 'tilt';
    const rows: [string, string][] = [['Steer', n.steer], ['Jump (hold in the air: spin)', n.jump], ['Crouch (in the air: grab)', n.crouch]];
    return {
      frame: 'boxed',
      html: `<h2 class="ribbon">Paused</h2>
        <div class="col">${btn('resume', 'Resume', { cls: 'primary', icon: 'play' })}${btn('restart', 'Restart', { icon: 'replay' })}
          ${tilt ? btn('calibrate', 'Calibrate tilt', { icon: 'tilt' }) : ''}
          ${btn('settings', 'Settings', { icon: 'settings' })}${btn('quit', 'Quit', { icon: 'home', cls: 'quiet' })}</div>
        <div class="reminder">${rows.map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}
          ${n.flick ? `<div class="small">${esc(n.flick)}</div>` : ''}<div class="small">Jump + crouch in the air: backflip. Land it!</div></div>`,
      acts: {
        resume: () => app.run.resume(),
        back: () => app.run.resume(),
        restart: () => app.run.restart(),
        calibrate: () => { app.controls.calibrate(); app.notice('Tilt calibrated: this is straight ahead'); },
        settings: () => app.router.show('settings', { back: 'pause' }),
        quit: () => app.run.quit(),
      },
    };
  },
});
