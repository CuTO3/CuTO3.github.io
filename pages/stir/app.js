(function(){
  var canvas = document.getElementById('flask-canvas');
  var ctx = canvas.getContext('2d');
  var tlCanvas = document.getElementById('timeline-canvas');
  var tlCtx = tlCanvas.getContext('2d');
  var rpmInput = document.getElementById('rpm-range');
  var rpmVal = document.getElementById('rpm-val');
  var rpsVal = document.getElementById('rps-val');
  var speedInput = document.getElementById('speed-range');
  var speedVal = document.getElementById('speed-val');
  var stateLabel = document.getElementById('state-label');
  var stateSub = document.getElementById('state-sub');
  var dot = document.getElementById('dot');
  var occC = document.getElementById('occ-c'), occO = document.getElementById('occ-o'), occM = document.getElementById('occ-m');

  var C = { fg:'#1d1d1f', border:'#c7c7cc', muted:'#86868b',
            c:'#30d158', o:'#0a84ff', m:'#ff9f0a' };

  // ---------- model ----------
  var BAND_LO = 660, BAND_HI = 980, PEAK = 800;
  var stateNames = { center:'中心自转', orbit:'偏心公转', mixed:'自转+公转叠加' };
  var stateSubs = {
    center:'居中同步 · 磁子贴底自转，形成轴对称涡流',
    orbit:'贴壁滚动 · 磁子压在瓶壁上研磨，涡流被破坏',
    mixed:'准周期运动 · 自转与公转同时存在'
  };
  function regime(r){
    if (r < BAND_LO) return 'low';
    if (r > BAND_HI) return 'high';
    return 'band';
  }
  function weights(r){
    var p = (r - PEAK) / 160;
    var wOrb = Math.exp(-3 * p * p);
    var rest = 1 - wOrb;
    return { orbit: wOrb, center: rest * 0.75, mixed: rest * 0.25 };
  }
  function subText(r){
    var g = regime(r);
    if (g === 'low') return '低速同步区 · 居中态唯一稳定';
    if (g === 'high') return '高速定心区 · 流体动压使磁子回中';
    var w = weights(r);
    return '多稳区 · 吸引子占空比 公转 ' + Math.round(w.orbit*100) + '% / 中心 ' + Math.round(w.center*100) + '% / 叠加 ' + Math.round(w.mixed*100) + '%';
  }

  // ---------- Markov ----------
  var state = 'center', dwell = 0, MEAN_DWELL = 3.0;
  function pickState(r){
    var w = weights(r);
    var x = Math.random() * (w.center + w.orbit + w.mixed);
    if (x < w.center) return 'center';
    if (x < w.center + w.orbit) return 'orbit';
    return 'mixed';
  }
  function updateState(rpm, dt){
    if (regime(rpm) !== 'band'){ state = 'center'; dwell = 1; return; }
    dwell -= dt;
    if (dwell <= 0){
      state = pickState(rpm);
      dwell = MEAN_DWELL * (0.5 + Math.random());
    }
  }

  // ---------- eased visual params ----------
  var TARGET = {
    center: { ecc: 0.00, tumble: 1.0, orbitW: 1.0, vortex: 1.0 },
    orbit:  { ecc: 0.62, tumble: 0.15, orbitW: 1.0, vortex: 0.15 },
    mixed:  { ecc: 0.40, tumble: 1.4, orbitW: 0.8, vortex: 0.55 }
  };
  var vis = { ecc: 0, tumble: 1, orbitW: 1, vortex: 1, eccNow: 0 };
  var spinPhase = 0, orbitPhase = 0;
  var speedScale = 0.10;
  var ghostSpinStep = 0, ghostOrbStep = 0;
  var ouE = 0, ouW = 0;
  var trail = [];
  function ease(cur, target, dt, rate){
    return cur + (target - cur) * Math.min(1, rate * dt);
  }

  var TL_N = 600, tlData = new Array(TL_N).fill(null), tlAcc = 0;

  // ---------- geometry ----------
  var TILT = 0.32;
  function bottomPoint(cx, cy, R, ang, radFrac){
    var f = Math.min(0.995, Math.max(0, radFrac));
    return {
      x: cx + R * f * Math.cos(ang),
      y: cy + R * 0.80 * Math.sqrt(1 - f*f) + R * TILT * 0.25 * f * Math.sin(ang)
    };
  }

  // ---------- scene ----------
  function drawScene(rpm){
    var w = canvas.width, h = canvas.height;
    ctx.clearRect(0,0,w,h);
    var cx = w/2, cy = h*0.56, R = w*0.38;

    // continuous wall contact rattle
    var contact = 0;
    if (vis.ecc > 0.42) contact = Math.min(1, (vis.ecc - 0.42) / 0.14);
    var hit = contact;
    cx += (Math.random()*2-1) * 1.5 * contact;
    cy += (Math.random()*2-1) * 1.1 * contact;

    // chaotic orbit trail
    if (trail.length > 1){
      ctx.lineWidth = 2;
      for (var ti = 1; ti < trail.length; ti++){
        var age = ti / trail.length;
        ctx.strokeStyle = C.o;
        ctx.globalAlpha = 0.05 + 0.4 * age * age;
        ctx.beginPath();
        ctx.moveTo(trail[ti-1].x, trail[ti-1].y);
        ctx.lineTo(trail[ti].x, trail[ti].y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // wall contact flash
    if (hit > 0.15){
      ctx.strokeStyle = C.o;
      ctx.globalAlpha = Math.min(0.9, hit);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, R - 1, orbitPhase - 0.35, orbitPhase + 0.35);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // flask body
    var g = ctx.createRadialGradient(cx - R*0.35, cy - R*0.45, R*0.1, cx, cy, R*1.05);
    g.addColorStop(0, 'rgba(255,255,255,0.35)');
    g.addColorStop(0.55, 'rgba(240,245,250,0.10)');
    g.addColorStop(1, 'rgba(0,0,0,0.08)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI*2); ctx.fill();
    ctx.strokeStyle = C.border; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI*2); ctx.stroke();

    // liquid surface with funnel dip
    var liqR = R*0.94, liqY = cy + R*0.12;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, liqY, liqR*0.92, liqR*0.92*TILT, 0, 0, Math.PI*2);
    ctx.clip();
    var lg = ctx.createLinearGradient(cx, liqY - 40, cx, liqY + 60);
    lg.addColorStop(0, 'rgba(140,190,255,0.16)');
    lg.addColorStop(1, 'rgba(100,150,230,0.07)');
    ctx.fillStyle = lg;
    ctx.fillRect(cx-liqR, liqY-60, liqR*2, 140);

    var spd = Math.max(0.15, Math.min(1, rpm / 1150));
    var vStr = vis.vortex * (0.35 + 0.65 * spd);
    var dipDepth = R * 0.17 * vStr;
    var dipR = liqR * (0.25 + 0.45 * spd);
    var rimR = liqR * (0.07 + 0.13 * spd);
    if (vStr > 0.08){
      var vg = ctx.createRadialGradient(cx, liqY + dipDepth*0.6, 2, cx, liqY, dipR);
      vg.addColorStop(0, 'rgba(20,45,90,' + (0.34 * vStr).toFixed(3) + ')');
      vg.addColorStop(0.55, 'rgba(40,70,120,' + (0.12 * vStr).toFixed(3) + ')');
      vg.addColorStop(1, 'rgba(40,70,120,0)');
      ctx.fillStyle = vg;
      ctx.beginPath(); ctx.ellipse(cx, liqY, dipR, dipR*TILT, 0, 0, Math.PI*2); ctx.fill();
      ctx.strokeStyle = 'rgba(200,225,255,0.5)';
      ctx.lineWidth = 1.2;
      for (var ci = 1; ci <= 7; ci++){
        var ct = ci / 7;
        var crr = dipR * (1 - ct * (1 - rimR/dipR));
        var cyy = liqY + dipDepth * ct * ct;
        ctx.globalAlpha = (0.10 + 0.30 * vStr) * (1 - ct * 0.5);
        ctx.beginPath(); ctx.ellipse(cx, cyy, crr, crr*TILT, 0, 0, Math.PI*2); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(230,242,255,' + (0.45 * vStr).toFixed(3) + ')';
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.ellipse(cx, liqY + dipDepth, rimR, rimR*TILT, 0, 0, Math.PI*2); ctx.stroke();
    }
    // spiral arms winding into the dip
    ctx.strokeStyle = C.muted;
    ctx.lineWidth = 1.2;
    ctx.globalAlpha = 0.18 + 0.30 * vStr;
    var armReach = liqR * (0.30 + 0.50 * spd) * (0.5 + 0.5 * vis.vortex);
    for (var arm = 0; arm < 3; arm++){
      var arm0 = spinPhase * 1.4 + arm * (Math.PI*2/3);
      ctx.beginPath();
      for (var th = 0; th <= Math.PI*2.4; th += 0.12){
        var frac = th / (Math.PI*2.4);
        var rr = armReach * (1 - 0.85 * frac);
        var a = arm0 + th * 1.6;
        var px = cx + rr * Math.cos(a);
        var py = liqY + dipDepth * frac * frac + rr * TILT * Math.sin(a);
        if (th === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    // surface rim
    ctx.strokeStyle = C.border; ctx.globalAlpha = 0.55; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.ellipse(cx, liqY, liqR*0.92, liqR*0.92*TILT, 0, 0, Math.PI*2); ctx.stroke();
    ctx.globalAlpha = 1;

    // neck
    ctx.strokeStyle = C.border; ctx.lineWidth = 2.5;
    var nk = R*0.24, nh = R*0.42;
    ctx.beginPath();
    ctx.moveTo(cx - nk, cy - R*0.98);
    ctx.lineTo(cx - nk*0.8, cy - R*0.98 - nh);
    ctx.moveTo(cx + nk, cy - R*0.98);
    ctx.lineTo(cx + nk*0.8, cy - R*0.98 - nh);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx, cy - R*0.98 - nh, nk*0.8, nk*0.8*TILT, 0, 0, Math.PI*2);
    ctx.stroke();

    // center marker
    var c0 = bottomPoint(cx, cy, R, 0, 0);
    ctx.fillStyle = C.muted; ctx.globalAlpha = 0.7;
    ctx.beginPath(); ctx.arc(c0.x, c0.y, 3, 0, Math.PI*2); ctx.fill();
    ctx.globalAlpha = 1;

    // stir bar
    var barHalf = R * 0.33, barW = R * 0.12;
    var orbitAlign = (state === 'orbit') ? 1 : (vis.tumble < 0.5 ? 0.6 : 0.25);
    function pose(oPh, sPh){
      var e = vis.eccNow;
      var p = bottomPoint(cx, cy, R, oPh, e);
      var tangent = oPh + Math.PI/2;
      var spinAng = sPh * vis.tumble;
      var angle = (1 - orbitAlign) * spinAng + orbitAlign * tangent;
      return { x: p.x, y: p.y, angle: angle, squash: 1 - 0.35 * Math.abs(Math.sin(angle)) };
    }
    function drawBar(p, alpha){
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.save();
      ctx.translate(p.x + 3, p.y + 6);
      ctx.rotate(p.angle); ctx.scale(p.squash, 1);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      capsule(-barHalf, -barW/2, barHalf*2, barW, barW/2); ctx.fill();
      ctx.restore();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle); ctx.scale(p.squash, 1);
      var cg = ctx.createLinearGradient(0, -barW/2, 0, barW/2);
      cg.addColorStop(0, 'rgba(255,255,255,0.98)');
      cg.addColorStop(0.35, 'rgba(238,241,245,0.96)');
      cg.addColorStop(1, 'rgba(150,158,168,0.96)');
      ctx.fillStyle = cg;
      capsule(-barHalf, -barW/2, barHalf*2, barW, barW/2); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = 1;
      capsule(-barHalf, -barW/2, barHalf*2, barW, barW/2); ctx.stroke();
      ctx.strokeStyle = 'rgba(90,98,110,0.9)'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(-barHalf*0.45, 0); ctx.lineTo(barHalf*0.45, 0); ctx.stroke();
      ctx.fillStyle = 'rgba(120,128,140,0.9)';
      ctx.beginPath(); ctx.arc(0, 0, barW*0.16, 0, Math.PI*2); ctx.fill();
      ctx.restore();
    }
    if (ghostSpinStep > 0.15 || ghostOrbStep > 0.15){
      for (var gi = 3; gi >= 1; gi--){
        var gp = pose(orbitPhase - ghostOrbStep * gi, spinPhase - ghostSpinStep * gi);
        drawBar(gp, 0.08 + 0.025 * (3 - gi));
      }
    }
    var mainPose = pose(orbitPhase, spinPhase);
    drawBar(mainPose, 1);
    trail.push({ x: mainPose.x, y: mainPose.y });
    if (trail.length > 160) trail.shift();

    // glass highlight
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(cx, cy, R*0.9, Math.PI*1.15, Math.PI*1.45); ctx.stroke();

    // stirrer plate
    ctx.strokeStyle = C.border; ctx.globalAlpha = 0.55; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(cx, cy + R*1.06, R*1.12, R*1.12*TILT*0.6, 0, 0, Math.PI*2); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  function capsule(x, y, w2, h2, r){
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w2, y, x + w2, y + h2, r);
    ctx.arcTo(x + w2, y + h2, x, y + h2, r);
    ctx.arcTo(x, y + h2, x, y, r);
    ctx.arcTo(x, y, x + w2, y, r);
    ctx.closePath();
  }

  function drawTimeline(){
    var w = tlCanvas.width, h = tlCanvas.height;
    tlCtx.clearRect(0,0,w,h);
    var bw = w / TL_N;
    var map = { center: C.c, orbit: C.o, mixed: C.m };
    for (var i=0;i<TL_N;i++){
      var s = tlData[i];
      if (s === null) continue;
      tlCtx.fillStyle = map[s];
      tlCtx.fillRect(i*bw, 0, Math.max(bw,1), h);
    }
  }

  // ---------- UI helpers ----------
  function paintSlider(el){
    var min = +el.min, max = +el.max, v = +el.value;
    el.style.setProperty('--fill', ((v - min) / (max - min) * 100) + '%');
  }
  function refreshInfo(rpm){
    rpmVal.textContent = rpm;
    rpsVal.textContent = (rpm / 60).toFixed(1);
    var w;
    var g = regime(rpm);
    if (g === 'band'){ w = weights(rpm); }
    else { w = { center: 1, orbit: 0, mixed: 0 }; }
    occC.style.width = (w.center*100).toFixed(1) + '%';
    occO.style.width = (w.orbit*100).toFixed(1) + '%';
    occM.style.width = (w.mixed*100).toFixed(1) + '%';
  }
  occC.style.background = 'var(--c)';
  occO.style.background = 'var(--o)';
  occM.style.background = 'var(--m)';

  var last = performance.now();
  function frame(now){
    var dt = Math.min((now - last)/1000, 0.05);
    last = now;
    var rpm = parseInt(rpmInput.value, 10);

    updateState(rpm, dt);
    var tgt = TARGET[state];
    var rate = 3.0;
    vis.ecc = ease(vis.ecc, tgt.ecc, dt, rate);
    vis.tumble = ease(vis.tumble, tgt.tumble, dt, rate);
    vis.orbitW = ease(vis.orbitW, tgt.orbitW, dt, rate);
    vis.vortex = ease(vis.vortex, tgt.vortex, dt, rate);

    var omega = rpm / 60 * 2 * Math.PI * speedScale;
    var chaos = Math.min(1, vis.ecc / 0.35);
    ouE += (-3.5 * ouE) * dt + (Math.random()*2-1) * 2.6 * Math.sqrt(dt) * chaos;
    ouW += (-2.8 * ouW) * dt + (Math.random()*2-1) * 3.0 * Math.sqrt(dt) * chaos;
    var eccNow = vis.ecc * (1 + 0.22 * ouE * chaos);
    eccNow = Math.max(0.05, Math.min(0.72, eccNow));
    var omOrb = omega * 0.55 * vis.orbitW * (0.15 + vis.ecc) * (1 + 0.55 * ouW * chaos);
    spinPhase += omega * dt;
    orbitPhase += omOrb * dt;
    ghostSpinStep = omega * vis.tumble / 60;
    ghostOrbStep = omOrb / 60;
    vis.eccNow = eccNow;

    tlAcc += dt;
    while (tlAcc >= 0.1){
      tlAcc -= 0.1;
      tlData.shift(); tlData.push(state);
    }

    drawScene(rpm);
    drawTimeline();

    var dotColor = { center: C.c, orbit: C.o, mixed: C.m }[state];
    if (dot.style.background !== dotColor){
      dot.style.background = dotColor;
      stateLabel.textContent = stateNames[state];
      var parts = subText(rpm).split('·');
      stateSub.textContent = stateSubs[state] + ' · ' + (parts[1] || parts[0]).trim();
    }
    refreshInfo(rpm);
    requestAnimationFrame(frame);
  }

  rpmInput.addEventListener('input', function(){
    refreshInfo(parseInt(rpmInput.value, 10));
    paintSlider(rpmInput);
  });
  speedInput.addEventListener('input', function(){
    speedScale = parseInt(speedInput.value, 10) / 100;
    speedVal.textContent = speedScale.toFixed(2);
    paintSlider(speedInput);
    document.querySelectorAll('.seg button').forEach(function(b){
      b.classList.toggle('on', Math.abs(+b.dataset.s - speedScale) < 0.005);
    });
  });
  document.querySelectorAll('.seg button').forEach(function(b){
    b.addEventListener('click', function(){
      speedScale = +b.dataset.s;
      speedInput.value = Math.round(speedScale * 100);
      speedVal.textContent = speedScale.toFixed(2);
      paintSlider(speedInput);
      document.querySelectorAll('.seg button').forEach(function(x){ x.classList.toggle('on', x === b); });
    });
  });
  paintSlider(rpmInput); paintSlider(speedInput);
  refreshInfo(800);

  requestAnimationFrame(frame);
})();
