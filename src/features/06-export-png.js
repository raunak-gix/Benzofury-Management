    /* =========================================================================
       CLIENT-SIDE HIGH-RES PNG EXPORT (NO EXTERNAL LIBRARIES)
    ========================================================================= */
    async function exportLineupPNG() {
      const f = getFormation();
      const W = 1080, H = 1350;
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      const g = c.getContext('2d');

      // Background
      const bg = g.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#091118');
      bg.addColorStop(1, '#05080b');
      g.fillStyle = bg;
      g.fillRect(0, 0, W, H);

      // Header
      const logoImg = document.querySelector('.club-logo-img');
      let textX = 60;
      if (logoImg && logoImg.complete && logoImg.naturalWidth > 0) {
        g.drawImage(logoImg, 58, 42, 92, 92);
        textX = 166;
      }

      g.fillStyle = '#38bdf8';
      g.font = '700 22px Inter, system-ui, sans-serif';
      g.fillText('MSL 2027  •  TACTICAL LINEUP', textX, 74);

      g.fillStyle = '#ffffff';
      g.font = '800 54px "Barlow Condensed", Inter, system-ui, sans-serif';
      g.fillText('BENZOFURY FC', textX, 128);

      g.textAlign = 'right';
      g.fillStyle = '#38bdf8';
      g.font = '800 44px "Barlow Condensed", Inter, system-ui, sans-serif';
      g.fillText(f.name, W - 60, 114);
      g.fillStyle = '#9bb0bf';
      g.font = '600 18px Inter, system-ui, sans-serif';
      g.fillText(f.category.toUpperCase(), W - 60, 140);
      g.textAlign = 'left';

      // Pitch Area
      const px = 60, py = 175, pw = W - 120, ph = 975;
      g.save();
      roundRect(g, px, py, pw, ph, 26);
      g.clip();

      const grass = g.createRadialGradient(px + pw / 2, py + ph * 0.45, 60, px + pw / 2, py + ph / 2, ph * 0.72);
      grass.addColorStop(0, '#227c42');
      grass.addColorStop(0.65, '#14552e');
      grass.addColorStop(1, '#0b321b');
      g.fillStyle = grass;
      g.fillRect(px, py, pw, ph);

      // Mowed stripes
      for (let i = 0; i < 12; i++) {
        g.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.032)' : 'rgba(0,0,0,0.048)';
        g.fillRect(px, py + (ph / 12) * i, pw, ph / 12);
      }

      // Markings
      g.strokeStyle = 'rgba(255,255,255,0.68)';
      g.lineWidth = 3;
      g.strokeRect(px + 28, py + 28, pw - 56, ph - 56);
      g.beginPath();
      g.moveTo(px + 28, py + ph / 2);
      g.lineTo(px + pw - 28, py + ph / 2);
      g.stroke();
      g.beginPath();
      g.arc(px + pw / 2, py + ph / 2, 92, 0, Math.PI * 2);
      g.stroke();

      // Penalty boxes
      g.strokeRect(px + pw * 0.21, py + 28, pw * 0.58, 155);
      g.strokeRect(px + pw * 0.35, py + 28, pw * 0.30, 56);
      g.strokeRect(px + pw * 0.21, py + ph - 183, pw * 0.58, 155);
      g.strokeRect(px + pw * 0.35, py + ph - 84, pw * 0.30, 56);

      // Links
      if (state.showLinks) {
        g.save();
        g.strokeStyle = 'rgba(255,255,255,0.22)';
        g.lineWidth = 2.5;
        g.setLineDash([8, 8]);
        (f.links || []).forEach(([a, b]) => {
          const p1 = getDisplayCoords(a), p2 = getDisplayCoords(b);
          g.beginPath();
          g.moveTo(px + (p1.x / 100) * pw, py + (p1.y / 100) * ph);
          g.lineTo(px + (p2.x / 100) * pw, py + (p2.y / 100) * ph);
          g.stroke();
        });
        g.restore();
      }

      // Tokens
      DEFAULT_STARTING_XI.forEach((slot) => {
        const player = state.startingSlots[slot.id];
        const role = getEffectiveRole(slot.id);
        const line = getLineFromRole(role);
        const pos = getDisplayCoords(slot.id);
        const cx = px + (pos.x / 100) * pw;
        const cy = py + (pos.y / 100) * ph;

        const colors = {
          gk: ['#fbbf24', '#d97706', '#1f1402'],
          def: ['#3b82f6', '#1e40af', '#ffffff'],
          mid: ['#38bdf8', '#0284c7', '#031f33'],
          fwd: ['#fb7185', '#be123c', '#ffffff'],
        }[line];

        g.fillStyle = 'rgba(0,0,0,0.38)';
        g.beginPath();
        g.ellipse(cx, cy + 36, 26, 9, 0, 0, Math.PI * 2);
        g.fill();

        const grad = g.createLinearGradient(cx - 28, cy - 28, cx + 28, cy + 28);
        grad.addColorStop(0, colors[0]);
        grad.addColorStop(1, colors[1]);
        g.fillStyle = grad;
        g.beginPath();
        g.arc(cx, cy, 34, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = '#ffffff';
        g.lineWidth = 3.5;
        g.stroke();

        g.fillStyle = colors[2];
        g.font = '800 22px "Barlow Condensed", Inter, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(role, cx, cy + 1);

        if (state.captainSlotId === slot.id) {
          g.fillStyle = '#facc15';
          g.beginPath();
          g.arc(cx + 25, cy - 25, 13, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = '#1f1602';
          g.font = '900 14px Inter, sans-serif';
          g.fillText('C', cx + 25, cy - 24);
        }

        // Nameplate
        g.font = '700 18px Inter, sans-serif';
        const tw = g.measureText(player.name).width + 24;
        g.fillStyle = 'rgba(6,10,14,0.9)';
        roundRect(g, cx - tw / 2, cy + 40, tw, 29, 7);
        g.fill();
        g.strokeStyle = 'rgba(255,255,255,0.22)';
        g.lineWidth = 1.2;
        g.stroke();
        g.fillStyle = '#ffffff';
        g.fillText(player.name, cx, cy + 55);
      });

      // Include telestrator ink strokes if any exist
      if (strokes.length > 0) {
        strokes.forEach((s) => {
          if (!s.pts.length) return;
          g.save();
          g.strokeStyle = s.color;
          g.lineWidth = 4.5;
          g.lineCap = 'round';
          g.lineJoin = 'round';
          g.shadowColor = 'rgba(0,0,0,0.45)';
          g.shadowBlur = 6;
          if (s.tool === 'arrow' && s.pts.length >= 2) {
            const p1 = s.pts[0], p2 = s.pts[s.pts.length - 1];
            const x1 = px + p1.x * pw, y1 = py + p1.y * ph;
            const x2 = px + p2.x * pw, y2 = py + p2.y * ph;
            g.setLineDash([12, 8]);
            g.beginPath();
            g.moveTo(x1, y1);
            g.lineTo(x2, y2);
            g.stroke();
            g.setLineDash([]);
            if (Math.hypot(x2 - x1, y2 - y1) > 14) {
              const ang = Math.atan2(y2 - y1, x2 - x1);
              const len = 18;
              g.fillStyle = s.color;
              g.beginPath();
              g.moveTo(x2, y2);
              g.lineTo(x2 - len * Math.cos(ang - Math.PI / 6), y2 - len * Math.sin(ang - Math.PI / 6));
              g.lineTo(x2 - len * Math.cos(ang + Math.PI / 6), y2 - len * Math.sin(ang + Math.PI / 6));
              g.closePath();
              g.fill();
            }
          } else {
            g.beginPath();
            g.moveTo(px + s.pts[0].x * pw, py + s.pts[0].y * ph);
            for (let i = 1; i < s.pts.length; i++) {
              g.lineTo(px + s.pts[i].x * pw, py + s.pts[i].y * ph);
            }
            g.stroke();
          }
          g.restore();
        });
      }

      g.restore();

      // Bench strip
      g.textAlign = 'left';
      g.textBaseline = 'alphabetic';
      g.fillStyle = '#38bdf8';
      g.font = '700 18px Inter, system-ui, sans-serif';
      g.fillText('SUBSTITUTES BENCH', 60, 1205);

      g.fillStyle = '#cbd5e1';
      g.font = '500 20px Inter, system-ui, sans-serif';
      const benchLine1 = state.substitutes.slice(0, 5).map((s) => s.fullName).join('  •  ');
      const benchLine2 = state.substitutes.slice(5).map((s) => s.fullName).join('  •  ');
      g.fillText(benchLine1, 60, 1245);
      g.fillText(benchLine2, 60, 1280);

      if (coachesList.length > 0) {
        g.fillStyle = '#7dd3fc';
        g.font = '700 15px Inter, system-ui, sans-serif';
        g.fillText(`COACHES:  ${coachesList.map((co) => co.name).join('  •  ')}`, 60, 1318);
      }

      await saveCanvasAsPng(c, `Benzofury-FC-${f.id}.png`);
    }

    let _exportPreviewState = { blob: null, url: '', dataUrl: '', filename: 'benzofury-export.png' };

    function closeExportPreviewModal() {
      document.getElementById('export-preview-modal')?.classList.remove('is-open');
    }

    function openExportPreviewModal(blob, dataUrl, filename) {
      const modal = document.getElementById('export-preview-modal');
      const img = document.getElementById('export-preview-img');
      const title = document.getElementById('export-preview-title');
      const shareBtn = document.getElementById('export-preview-share');
      const dlBtn = document.getElementById('export-preview-download');
      if (!modal || !img) return;
      if (_exportPreviewState.url) {
        try { URL.revokeObjectURL(_exportPreviewState.url); } catch (e) {}
      }
      const blobUrl = blob ? URL.createObjectURL(blob) : '';
      _exportPreviewState = { blob, url: blobUrl, dataUrl, filename };
      img.src = dataUrl || blobUrl;
      if (title) title.textContent = filename;

      const canFileShare = (() => {
        if (!blob || !navigator.share) return false;
        try {
          const f = new File([blob], filename, { type: 'image/png' });
          return !navigator.canShare || navigator.canShare({ files: [f] });
        } catch (e) {
          return false;
        }
      })();
      if (shareBtn) {
        shareBtn.style.display = canFileShare ? 'inline-flex' : 'none';
        shareBtn.onclick = async () => {
          try {
            const file = new File([blob], filename, { type: 'image/png' });
            await navigator.share({ files: [file], title: filename });
          } catch (err) {
            if (err && err.name !== 'AbortError') showToast('Press & hold the image to save it.');
          }
        };
      }
      if (dlBtn) {
        dlBtn.onclick = async () => {
          const native = window.BenzofuryNative;
          if (native && typeof native.savePng === 'function' && dataUrl) {
            try {
              const ok = native.savePng(dataUrl, filename);
              if (ok) {
                showToast(`Saved ${filename} to Gallery!`);
                return;
              }
            } catch (e) {}
          }
          const isMobile = !!window.Capacitor || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
          if (isMobile && dataUrl) {
            dlBtn.disabled = true;
            const prevTxt = dlBtn.textContent;
            dlBtn.textContent = 'Preparing...';
            try {
              const res = await fetch('/api/export-png', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ dataUrl, filename }),
              });
              const json = await res.json();
              if (res.ok && json.url) {
                const a = document.createElement('a');
                a.href = json.url;
                a.download = filename;
                a.target = '_blank';
                a.rel = 'noopener';
                document.body.appendChild(a);
                a.click();
                a.remove();
                showToast(window.Capacitor ? 'If download did not start, update the APK or long-press the image to save.' : `Downloading ${filename}...`);
                return;
              }
            } catch (e) {}
            finally {
              dlBtn.disabled = false;
              dlBtn.textContent = prevTxt;
            }
          }
          try {
            const a = document.createElement('a');
            a.download = filename;
            a.href = blobUrl || dataUrl;
            document.body.appendChild(a);
            a.click();
            a.remove();
            showToast(`Downloaded ${filename}`);
          } catch (e) {
            showToast('Press & hold the image to save it.');
          }
        };
      }
      modal.classList.add('is-open');
    }

    function canvasToPngBlob(canvas) {
      return new Promise((resolve) => {
        try {
          if (typeof canvas.toBlob === 'function') {
            canvas.toBlob((b) => resolve(b || null), 'image/png');
          } else {
            resolve(null);
          }
        } catch (e) {
          resolve(null);
        }
      });
    }

    async function saveCanvasAsPng(canvas, filename) {
      let dataUrl = '';
      try {
        dataUrl = canvas.toDataURL('image/png');
      } catch (err) {
        showToast('Could not export PNG (image security error).');
        return;
      }
      const blob = await canvasToPngBlob(canvas);
      const isMobileOrApp =
        !!window.Capacitor ||
        /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '') ||
        window.innerWidth <= 768;

      if (isMobileOrApp) {
        // 1. New Android APK native bridge: saves PNG straight to Gallery (Pictures/Benzofury FC) in 1 tap!
        if (window.BenzofuryNative && typeof window.BenzofuryNative.savePng === 'function' && dataUrl) {
          try {
            const saved = window.BenzofuryNative.savePng(dataUrl, filename);
            if (saved) {
              showToast(`Saved ${filename} to Gallery!`);
              return;
            }
          } catch (e) {}
        }
        // 2. Native Share Sheet on mobile browsers (Save to Gallery / WhatsApp / Files in 1 tap)
        if (blob && navigator.share) {
          try {
            const file = new File([blob], filename, { type: 'image/png' });
            if (!navigator.canShare || navigator.canShare({ files: [file] })) {
              await navigator.share({ files: [file], title: filename });
              showToast(`Ready to save/share: ${filename}`);
              return;
            }
          } catch (err) {
            if (err && err.name === 'AbortError') return;
            // Fall through to in-app preview modal where user can long-press to save
          }
        }
        // Fallback for Capacitor Android/iOS WebView when file share is unavailable:
        openExportPreviewModal(blob, dataUrl, filename);
        showToast('Tap Share / Save, or press & hold image to save.');
        return;
      }

      // Desktop browser: instant direct PNG download
      try {
        const href = blob ? URL.createObjectURL(blob) : dataUrl;
        const link = document.createElement('a');
        link.download = filename;
        link.href = href;
        document.body.appendChild(link);
        link.click();
        link.remove();
        if (blob) setTimeout(() => { try { URL.revokeObjectURL(href); } catch (e) {} }, 4000);
        showToast(`Exported ${filename}`);
      } catch (e) {
        openExportPreviewModal(blob, dataUrl, filename);
      }
    }

    function roundRect(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

