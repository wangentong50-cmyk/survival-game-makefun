// Emberwood renderer: canvas 2D, all art drawn in code. Screens: title,
// play, craft menu, paused, win, game over. HUD: health, hunger, day +
// sun/moon dial, inventory, crafted gear, message line.
import { DAY, PLAYER, RECIPES, VIEW, WORLD } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_CRAFT = 'craft';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_WIN = 'win';
export const SCREEN_OVER = 'over';

const ITEM_COLOR = { wood: '#c98f4e', stone: '#b8b8c8', berry: '#e87ab8', fiber: '#d8e88a', meat: '#b0703a' };
const ITEM_LABEL = { wood: 'Wood', stone: 'Stone', berry: 'Berry', fiber: 'Fiber', meat: 'Meat' };

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const DPR = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = VIEW.width * DPR;
  canvas.height = VIEW.height * DPR;
  ctx.scale(DPR, DPR);

  function nightAlpha(state) {
    if (state.phase === 'day') return 0.12 * state.phaseTime / DAY.dayLength;
    // night: dark, deepest mid-night
    const t = state.phaseTime / DAY.nightLength;
    return 0.62 - 0.18 * Math.abs(t - 0.5) * 2;
  }

  function drawWeather(state) {
    if (state.weather === 'rain') {
      // Slanted rain streaks, scrolling with time.
      ctx.strokeStyle = 'rgba(180,200,230,0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < 90; i += 1) {
        const x = ((i * 137 + state.time * 420) % (VIEW.width + 40)) - 20;
        const y = ((i * 251 + state.time * 640) % (VIEW.height + 30)) - 15;
        ctx.moveTo(x, y);
        ctx.lineTo(x - 7, y + 16);
      }
      ctx.stroke();
    } else if (state.weather === 'fog') {
      // Slow-drifting fog banks.
      for (let i = 0; i < 4; i += 1) {
        const fx = ((i * 397 + state.time * 14) % (VIEW.width + 500)) - 250;
        const fy = 90 + i * 150 + Math.sin(state.time * 0.3 + i * 2) * 24;
        const fog = ctx.createRadialGradient(fx, fy, 20, fx, fy, 260);
        fog.addColorStop(0, 'rgba(200,210,220,0.16)');
        fog.addColorStop(1, 'rgba(200,210,220,0)');
        ctx.fillStyle = fog;
        ctx.beginPath(); ctx.ellipse(fx, fy, 260, 90, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  function drawGround(cam, state) {
    const g = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    if (state.phase === 'day') { g.addColorStop(0, '#7fae5a'); g.addColorStop(1, '#5d8f43'); }
    else { g.addColorStop(0, '#2c3d2e'); g.addColorStop(1, '#1d2b20'); }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // grass tufts + flowers, deterministic from position
    ctx.save();
    for (let gx = Math.floor(cam.x / 48) * 48; gx < cam.x + VIEW.width + 48; gx += 48) {
      for (let gy = Math.floor(cam.y / 48) * 48; gy < cam.y + VIEW.height + 48; gy += 48) {
        const h = ((gx * 73856093) ^ (gy * 19349663)) >>> 0;
        const x = gx - cam.x + (h % 40);
        const y = gy - cam.y + ((h >> 5) % 40);
        if (h % 3 === 0) {
          ctx.strokeStyle = state.phase === 'day' ? '#4c7a35' : '#243423';
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 3, y - 8); ctx.moveTo(x + 3, y); ctx.lineTo(x + 6, y - 7); ctx.stroke();
        } else if (h % 17 === 0) {
          ctx.fillStyle = state.phase === 'day' ? '#e8a8d8' : '#5a4460';
          ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
    ctx.restore();
    // world border: darker forest edge
    ctx.strokeStyle = 'rgba(20,40,20,0.55)';
    ctx.lineWidth = 10;
    ctx.strokeRect(-cam.x - 5, -cam.y - 5, WORLD.width + 10, WORLD.height + 10);
  }

  function drawNode(n, cam, state) {
    const x = n.x - cam.x; const y = n.y - cam.y;
    if (x < -60 || x > VIEW.width + 60 || y < -60 || y > VIEW.height + 60) return;
    const wob = Math.sin(state.time * 2 + n.wobble) * 2;
    if (n.kind === 'tree') {
      ctx.fillStyle = '#6b4a2a';
      ctx.fillRect(x - 5, y - 6, 10, 26);
      ctx.fillStyle = n.amount > 0 ? '#3f7d33' : '#5a6b45';
      ctx.beginPath(); ctx.moveTo(x + wob, y - 52); ctx.lineTo(x - 26, y - 6); ctx.lineTo(x + 26, y - 6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = n.amount > 0 ? '#4c8f3c' : '#66754f';
      ctx.beginPath(); ctx.moveTo(x + wob, y - 72); ctx.lineTo(x - 18, y - 34); ctx.lineTo(x + 18, y - 34); ctx.closePath(); ctx.fill();
      if (n.amount > 0) { ctx.fillStyle = '#c98f4e'; ctx.fillRect(x - 12, y - 58, 5, 5); ctx.fillRect(x + 8, y - 46, 5, 5); }
    } else if (n.kind === 'rock') {
      ctx.fillStyle = '#9a9aa8';
      ctx.beginPath(); ctx.ellipse(x, y, 24, 17, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#c8c8d8';
      ctx.beginPath(); ctx.ellipse(x - 6, y - 6, 12, 8, -0.3, 0, Math.PI * 2); ctx.fill();
    } else if (n.kind === 'bush') {
      ctx.fillStyle = n.amount > 0 ? '#2f6b2f' : '#4a5a3a';
      ctx.beginPath(); ctx.arc(x - 10, y, 13, 0, Math.PI * 2); ctx.arc(x + 10, y, 13, 0, Math.PI * 2); ctx.arc(x, y - 8, 14, 0, Math.PI * 2); ctx.fill();
      if (n.amount > 0) {
        ctx.fillStyle = '#e87ab8';
        for (const [bx, by] of [[-10, -4], [8, -10], [2, 2]]) { ctx.beginPath(); ctx.arc(x + bx, y + by, 4, 0, Math.PI * 2); ctx.fill(); }
      }
    } else { // grass tuft to gather fiber
      ctx.strokeStyle = n.amount > 0 ? '#d8e88a' : '#7a8a5a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (const dx of [-12, -4, 4, 12]) { ctx.moveTo(x + dx, y + 8); ctx.quadraticCurveTo(x + dx + wob, y - 12, x + dx + wob * 2, y - 22); }
      ctx.stroke();
    }
    if (n.amount < n.max && n.amount > 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${n.amount}/${n.max}`, x, y - 78);
    }
  }

  function drawTrap(t, cam) {
    const x = t.x - cam.x; const y = t.y - cam.y;
    ctx.strokeStyle = '#c8a86a';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(x, y, 16, 9, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 10, y - 6); ctx.lineTo(x + 10, y + 6);
    ctx.moveTo(x + 10, y - 6); ctx.lineTo(x - 10, y + 6);
    ctx.stroke();
  }

  function drawFire(f, cam, state) {
    const x = f.x - cam.x; const y = f.y - cam.y;
    const flick = Math.sin(state.time * 9 + f.x) * 3 + Math.sin(state.time * 23) * 2;
    // glow
    const glow = ctx.createRadialGradient(x, y, 8, x, y, f.kind === 'signal' ? 220 : 150);
    glow.addColorStop(0, 'rgba(255,180,80,0.55)');
    glow.addColorStop(1, 'rgba(255,180,80,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(x, y, f.kind === 'signal' ? 220 : 150, 0, Math.PI * 2); ctx.fill();
    // stones
    ctx.fillStyle = '#8a8a98';
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath(); ctx.arc(x + Math.cos(a) * 20, y + Math.sin(a) * 12, 5, 0, Math.PI * 2); ctx.fill();
    }
    // flame
    ctx.fillStyle = '#ff7a2a';
    ctx.beginPath();
    ctx.moveTo(x - 12, y); ctx.quadraticCurveTo(x - 8 + flick, y - 34, x, y - 44 - flick);
    ctx.quadraticCurveTo(x + 8 + flick, y - 34, x + 12, y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath();
    ctx.moveTo(x - 6, y); ctx.quadraticCurveTo(x - 4, y - 20, x, y - 28);
    ctx.quadraticCurveTo(x + 4, y - 20, x + 6, y); ctx.closePath(); ctx.fill();
    if (f.kind === 'signal') {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(x, y - 40); ctx.quadraticCurveTo(x + 20, y - 120, x - 10, y - 200); ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 15px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('SIGNAL FIRE — RESCUE COMING', clamp(x, 150, VIEW.width - 150), y - 210);
    }
  }

  function drawWolf(w, cam, state) {
    const x = w.x - cam.x; const y = w.y - cam.y;
    const run = Math.sin(state.time * 10 + w.howl) * 3;
    const s = w.alpha ? 1.3 : 1; // alphas are bigger
    ctx.fillStyle = w.alpha ? '#3a3348' : '#4a4a58';
    ctx.beginPath(); ctx.ellipse(x, y, 22 * s, 13 * s, 0, 0, Math.PI * 2); ctx.fill();
    const dir = state.player.x >= w.x ? 1 : -1;
    ctx.beginPath(); ctx.arc(x + dir * 18 * s, y - 8 * s, 10 * s, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x + dir * 14 * s, y - 16 * s); ctx.lineTo(x + dir * 10 * s, y - 26 * s); ctx.lineTo(x + dir * 20 * s, y - 18 * s); ctx.closePath(); ctx.fill();
    if (w.alpha) {
      // gold crest on the alpha's head
      ctx.fillStyle = '#ffd76a';
      ctx.beginPath(); ctx.moveTo(x + dir * 12 * s, y - 20 * s); ctx.lineTo(x + dir * 18 * s, y - 30 * s); ctx.lineTo(x + dir * 24 * s, y - 20 * s); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = w.alpha ? '#ffd76a' : '#ff3b30';
    ctx.beginPath(); ctx.arc(x + dir * 21 * s, y - 10 * s, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = w.alpha ? '#3a3348' : '#4a4a58'; ctx.lineWidth = 4;
    for (const [lx, ly] of [[-12, 10], [-4, 12], [6, 12], [14, 10]]) {
      ctx.beginPath(); ctx.moveTo(x + lx * s, y + 6 * s); ctx.lineTo(x + lx * s + run * 0.4, y + 14 * s); ctx.stroke();
    }
    // health bar (scaled to this wolf's own max health)
    const maxHp = w.maxHealth ?? 30;
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(x - 16, y - 34 * s, 32, 5);
    ctx.fillStyle = w.alpha ? '#ffd76a' : '#ff5a4a'; ctx.fillRect(x - 16, y - 34 * s, 32 * (w.health / maxHp), 5);
    if (w.alpha) {
      ctx.fillStyle = '#ffd76a'; ctx.font = 'bold 10px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('ALPHA', x, y - 40 * s);
    }
  }

  function drawPlayer(p, cam, state) {
    const x = p.x - cam.x; const y = p.y - cam.y;
    const bob = Math.sin(state.time * 8) * 1.5;
    ctx.save();
    if (p.hurtFlash > 0) ctx.globalAlpha = 0.55 + 0.45 * Math.sin(state.time * 30);
    // shadow + marker ring so the hero reads at a glance
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(x, y + 14, 15, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(x, y + 14, 19, 8, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('WREN', x, y - 30);
    // body: hooded forager in a bright green cloak
    ctx.fillStyle = '#4da35e';
    ctx.beginPath(); ctx.arc(x, y + bob, 15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2c5c39';
    ctx.beginPath(); ctx.arc(x, y - 10 + bob, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f2c98a';
    ctx.beginPath(); ctx.arc(x + p.facing * 4, y - 10 + bob, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3e7d4e';
    ctx.beginPath(); ctx.moveTo(x - 9, y - 16 + bob); ctx.lineTo(x + p.facing * 2, y - 24 + bob); ctx.lineTo(x + 9, y - 14 + bob); ctx.closePath(); ctx.fill();
    // spear / torch in hand
    if (p.hasSpear) {
      ctx.strokeStyle = '#8a6a3a'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x + p.facing * 12, y + 12); ctx.lineTo(x + p.facing * 22, y - 26); ctx.stroke();
      ctx.fillStyle = '#d8d8e8';
      ctx.beginPath(); ctx.moveTo(x + p.facing * 22, y - 26); ctx.lineTo(x + p.facing * 18, y - 16); ctx.lineTo(x + p.facing * 26, y - 16); ctx.closePath(); ctx.fill();
    }
    if (p.hasTorch) {
      const flick = Math.sin(state.time * 11) * 2;
      const glow = ctx.createRadialGradient(x + p.facing * 20, y - 6, 2, x + p.facing * 20, y - 6, 60);
      glow.addColorStop(0, 'rgba(255,190,90,0.5)'); glow.addColorStop(1, 'rgba(255,190,90,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x + p.facing * 20, y - 6, 60, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff9d3c';
      ctx.beginPath(); ctx.arc(x + p.facing * 20, y - 6 + flick, 6, 0, Math.PI * 2); ctx.fill();
    }
    // swing arc
    if (p.swing > 0) {
      ctx.strokeStyle = `rgba(255,255,255,${p.swing * 0.8})`;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(x, y, 40, -0.6 + (1 - p.swing) * 2.2, 0.4 + (1 - p.swing) * 2.2); ctx.stroke();
    }
    ctx.restore();
    // gather progress ring
    if (p.gatherTarget && p.gatherTimer > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(p.gatherTarget.x - cam.x, p.gatherTarget.y - cam.y - 40, 14, -Math.PI / 2, -Math.PI / 2 + (p.gatherTimer / 0.9) * Math.PI * 2); ctx.stroke();
    }
  }

  function drawNight(state) {
    const a = nightAlpha(state);
    if (a <= 0.02) return;
    ctx.fillStyle = `rgba(8,12,40,${a})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // moon
    if (state.phase === 'night') {
      ctx.fillStyle = '#f4f1de';
      ctx.beginPath(); ctx.arc(VIEW.width - 90, 70, 26, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#d8d4b8';
      ctx.beginPath(); ctx.arc(VIEW.width - 98, 64, 6, 0, Math.PI * 2); ctx.arc(VIEW.width - 82, 76, 4, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawSky(state) {
    // Golden hour: warm tint at the end of the day and the start of night.
    const frac = state.timeOfDayFrac ?? 0;
    let dusk = 0;
    if (state.phase === 'day' && frac > 0.75) dusk = ((frac - 0.75) / 0.25) * 0.24;
    else if (state.phase === 'night' && frac < 0.2) dusk = ((0.2 - frac) / 0.2) * 0.18;
    if (dusk > 0) {
      const g = ctx.createLinearGradient(0, 0, 0, VIEW.height);
      g.addColorStop(0, `rgba(255,140,40,${dusk})`);
      g.addColorStop(1, `rgba(255,90,40,${dusk * 0.6})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
    if (state.phase !== 'night') return;
    // Stars, twinkling over the dark forest.
    for (let i = 0; i < 70; i += 1) {
      const x = (i * 173 + 31) % VIEW.width;
      const y = (i * 97 + 17) % 240;
      const tw = 0.35 + 0.55 * Math.abs(Math.sin(state.time * 1.6 + i * 1.7));
      ctx.globalAlpha = tw;
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(x, y, 1 + (i % 3) * 0.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Fireflies drift near the bushes after dark.
    for (let i = 0; i < 14; i += 1) {
      const bx = (i * 311 + 80) % VIEW.width;
      const by = 150 + ((i * 197 + 40) % 420);
      const x = bx + Math.sin(state.time * 0.7 + i * 2.3) * 16;
      const y = by + Math.cos(state.time * 0.9 + i * 1.3) * 10;
      const glow = 0.4 + 0.6 * Math.abs(Math.sin(state.time * 2 + i));
      ctx.globalAlpha = glow;
      ctx.fillStyle = '#d8ff7a';
      ctx.beginPath(); ctx.arc(x, y, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = glow * 0.25;
      ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function bar(x, y, w, h, frac, fill, label) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
    ctx.fillStyle = '#222';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w * clamp(frac, 0, 1), h);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 6, y + h - 4);
  }

  function drawHUD(state, screen) {
    const p = state.player;
    // top-left: health + hunger
    bar(16, 16, 220, 20, p.health / PLAYER.maxHealth, p.health > 30 ? '#e84a3a' : '#ff2a1a', `♥ ${Math.ceil(p.health)}`);
    bar(16, 42, 220, 20, p.hunger / PLAYER.maxHunger, '#e8a33a', `🍖 ${Math.ceil(p.hunger)}`);
    // top-center: day dial
    const dialX = VIEW.width / 2;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath(); ctx.arc(dialX, 34, 26, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(dialX, 34, 26, 0, Math.PI * 2); ctx.stroke();
    const frac = state.timeOfDayFrac ?? 0;
    const ang = -Math.PI / 2 + frac * Math.PI * 2;
    ctx.fillStyle = state.phase === 'day' ? '#ffd94a' : '#cfd8ff';
    ctx.beginPath(); ctx.arc(dialX + Math.cos(ang) * 18, 34 + Math.sin(ang) * 18, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 14px system-ui, sans-serif'; ctx.textAlign = 'center';
    const weatherLabel = state.weather === 'rain' ? ' · 🌧 Rain' : state.weather === 'fog' ? ' · 🌫 Fog' : '';
    ctx.fillText(`Day ${Math.min(state.day, DAY.daysToWin)} / ${DAY.daysToWin} — ${state.phase === 'day' ? '☀ Day' : '☾ Night'}${weatherLabel}`, dialX, 78);
    // top-right: kills / gathered
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(VIEW.width - 176, 14, 160, 46);
    ctx.fillStyle = '#fff'; ctx.font = '13px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(`🐺 Wolves beaten: ${state.kills}`, VIEW.width - 166, 32);
    ctx.fillText(`🌲 Gathered: ${state.gathered}`, VIEW.width - 166, 52);
    // bottom: inventory
    const invY = VIEW.height - 66;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(16, invY - 8, 580, 58);
    let ix = 28;
    for (const key of ['wood', 'stone', 'berry', 'fiber', 'meat']) {
      ctx.fillStyle = ITEM_COLOR[key];
      ctx.beginPath(); ctx.arc(ix, invY + 12, 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 14px system-ui, sans-serif'; ctx.textAlign = 'left';
      ctx.fillText(`${ITEM_LABEL[key]} ${p.inv[key]}`, ix + 14, invY + 17);
      ix += 112;
    }
    ctx.fillStyle = '#ffe9a8'; ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('E eat berry / cook meat at fire · C craft · Z sleep (shelter, at night) · Space gather · Click attack', 16, invY + 42);
    // gear
    const gear = [];
    if (p.hasTorch) gear.push('🔥 Torch');
    if (p.hasSpear) gear.push('🗡 Spear');
    if (p.hasShelter) gear.push('⛺ Shelter');
    if (state.traps.length) gear.push(`🪤 Snares ${state.traps.length}`);
    if (gear.length) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(VIEW.width - 176, invY - 8, 160, 30);
      ctx.fillStyle = '#fff'; ctx.font = '13px system-ui, sans-serif';
      ctx.fillText(gear.join('  '), VIEW.width - 166, invY + 12);
    }
    // message line (hidden under the crafting menu); when no message is
    // showing, the objective line takes the same spot so the player always
    // knows what to do next.
    if (state.messageTimer > 0 && screen !== SCREEN_CRAFT) {
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      const w = ctx.measureText(state.message).width + 24;
      ctx.fillRect((VIEW.width - w) / 2, 96, w, 28);
      ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 14px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(state.message, VIEW.width / 2, 115);
    } else if (screen === SCREEN_PLAY) {
      const obj = state.objectiveText ?? '';
      if (!obj) return;
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      const w = ctx.measureText(obj).width + 24;
      ctx.fillRect((VIEW.width - w) / 2, 96, w, 28);
      ctx.fillStyle = '#cfe8ff'; ctx.font = 'bold 14px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(`▸ ${obj}`, VIEW.width / 2, 115);
    }
    // floaters
    ctx.font = 'bold 13px system-ui, sans-serif'; ctx.textAlign = 'center';
    for (const f of state.floaters) {
      ctx.globalAlpha = clamp(f.life, 0, 1);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x - (state.camX ?? 0), f.y - (state.camY ?? 0));
    }
    ctx.globalAlpha = 1;
  }

  function drawCraft(state) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = '#1d2b1d';
    ctx.fillRect(340, 110, 600, 500);
    ctx.strokeStyle = '#8fd07a'; ctx.lineWidth = 2;
    ctx.strokeRect(340, 110, 600, 500);
    ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 24px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('Crafting — press 1-7, C to close', 640, 150);
    let y = 200;
    const keys = ['1', '2', '3', '4', '5', '6', '7'];
    Object.entries(RECIPES).forEach(([id, r], i) => {
      const afford = Object.entries(r.cost).every(([k, v]) => state.player.inv[k] >= v);
      const owned = (id === 'torch' && state.player.hasTorch) || (id === 'spear' && state.player.hasSpear)
        || (id === 'shelter' && state.player.hasShelter) || (id === 'signal' && state.fires.some((f) => f.kind === 'signal'))
        || (id === 'trap' && state.traps.length >= 3);
      ctx.fillStyle = afford && !owned ? '#e8f5d8' : '#8a9a8a';
      ctx.font = 'bold 18px system-ui, sans-serif'; ctx.textAlign = 'left';
      ctx.fillText(`${keys[i]}  ${r.name}   —   ${Object.entries(r.cost).map(([k, v]) => `${v} ${k}`).join(' + ')}${owned ? '   ✓ owned' : ''}`, 380, y);
      ctx.fillStyle = '#c8d8c8'; ctx.font = '15px system-ui, sans-serif';
      ctx.fillText(r.desc, 380, y + 24);
      y += 58;
    });
    ctx.fillStyle = '#ffe9a8'; ctx.font = '14px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('Your pack: ' + ['wood', 'stone', 'berry', 'fiber', 'meat'].map((k) => `${k} ${state.player.inv[k]}`).join(' · '), 640, 592);
  }

  function overlay(title, lines, accent) {
    ctx.fillStyle = 'rgba(0,0,0,0.62)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = accent;
    ctx.font = 'bold 44px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(title, VIEW.width / 2, 260);
    ctx.fillStyle = '#fff';
    ctx.font = '19px system-ui, sans-serif';
    lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 310 + i * 32));
  }

  function draw(state, screen, best) {
    ctx.clearRect(0, 0, VIEW.width, VIEW.height);
    const p = state.player;
    const camX = clamp(p.x - VIEW.width / 2, 0, WORLD.width - VIEW.width);
    const camY = clamp(p.y - VIEW.height / 2, 0, WORLD.height - VIEW.height);
    state.camX = camX; state.camY = camY;
    const cam = { x: camX, y: camY };
    if (screen === SCREEN_TITLE) {
      // title over a live forest backdrop
      drawGround(cam, state);
      for (const n of state.nodes) drawNode(n, cam, state);
      drawPlayer(p, cam, state);
      drawNight(state);
      // Embers drift up through the title screen.
      for (let i = 0; i < 26; i += 1) {
        const ex = (i * 197 + 40) % VIEW.width;
        const ey = VIEW.height - ((state.time * 22 + i * 53) % (VIEW.height + 40)) + 20;
        const glow = 0.3 + 0.5 * Math.abs(Math.sin(state.time * 1.8 + i));
        ctx.globalAlpha = glow;
        ctx.fillStyle = i % 3 === 0 ? '#ffd76a' : '#ff9d3c';
        ctx.beginPath(); ctx.arc(ex + Math.sin(state.time + i) * 8, ey, 2.5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 58px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('EMBERWOOD', VIEW.width / 2, 220);
      ctx.fillStyle = '#fff'; ctx.font = '22px system-ui, sans-serif';
      ctx.fillText('A survival game — gather, craft, outlast the night', VIEW.width / 2, 264);
      ctx.font = '17px system-ui, sans-serif';
      ctx.fillText('WASD / arrows move · Space gather · Click attack · E eat · C craft · Z sleep', VIEW.width / 2, 330);
      ctx.fillText('Survive 5 days, then light the Signal Fire and be rescued.', VIEW.width / 2, 360);
      ctx.fillStyle = '#ffb35c'; ctx.font = '16px system-ui, sans-serif';
      ctx.fillText('Wolves hunt in packs · weather changes daily · an alpha leads from night 3 · cook wolf meat at the fire', VIEW.width / 2, 394);
      ctx.fillStyle = '#8fd07a'; ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.fillText('Press ENTER or click to begin', VIEW.width / 2, 430);
      if (best > 0) {
        ctx.fillStyle = '#fff'; ctx.font = '15px system-ui, sans-serif';
        ctx.fillText(`Best so far: survived ${best} day${best === 1 ? '' : 's'}`, VIEW.width / 2, 470);
      }
      return;
    }
    drawGround(cam, state);
    for (const f of state.fires) drawFire(f, cam, state);
    for (const t of state.traps) drawTrap(t, cam);
    for (const n of state.nodes) drawNode(n, cam, state);
    for (const w of state.wolves) drawWolf(w, cam, state);
    // particles
    for (const pt of state.particles) {
      ctx.globalAlpha = clamp(pt.life * 2, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(pt.x - cam.x, pt.y - cam.y, 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    drawPlayer(p, cam, state);
    drawNight(state);
    drawSky(state);
    drawWeather(state);
    // vignette when hurt
    if (p.hurtFlash > 0) {
      ctx.fillStyle = `rgba(255,30,20,${p.hurtFlash * 0.35})`;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
    drawHUD(state, screen);
    if (screen === SCREEN_CRAFT) drawCraft(state);
    if (screen === SCREEN_PAUSED) overlay('Paused', ['Press P to resume'], '#ffe9a8');
    if (screen === SCREEN_WIN) {
      overlay('🏆 RESCUED!', [
        `You survived ${Math.min(state.day, DAY.daysToWin)} day${Math.min(state.day, DAY.daysToWin) === 1 ? '' : 's'} in Emberwood.`,
        `Gathered ${state.gathered} resources · beat ${state.kills} wolves · crafted ${state.crafted} things.`,
        'The signal fire did its work — a boat waits at the shore.',
        'Press R to play again',
      ], '#ffd76a');
    }
    if (screen === SCREEN_OVER) {
      overlay('You did not survive…', [
        state.overReason === 'starved' ? 'Hunger took you on day ' + state.day + '.' : 'The wolves took you on day ' + state.day + '.',
        `Gathered ${state.gathered} · wolves beaten ${state.kills} · crafted ${state.crafted}.`,
        'Press R to try again',
      ], '#ff7a6a');
    }
  }

  return { draw };
}
