/**
 * Dynamic Canvas Particle Network — Apple-style animated hero background
 * Creates flowing particles with connecting lines, responds to mouse movement
 */
class ParticleNetwork {
  constructor(canvasId, options = {}) {
    this.canvas = document.getElementById(canvasId);
    if (!this.canvas) return;
    this.ctx = this.canvas.getContext('2d');
    this.particles = [];
    this.mouse = { x: null, y: null, radius: 150 };

    this.options = {
      particleCount: options.particleCount || 80,
      particleColor: options.particleColor || 'rgba(0, 113, 227, 0.6)',
      lineColor: options.lineColor || 'rgba(0, 113, 227, 0.12)',
      particleSize: options.particleSize || 2.5,
      speed: options.speed || 0.4,
      connectDistance: options.connectDistance || 150,
      responsive: options.responsive !== false,
    };

    this.resize();
    this.init();
    this.animate();
    this.bindEvents();
  }

  resize() {
    const parent = this.canvas.parentElement;
    this.width = parent ? parent.offsetWidth : window.innerWidth;
    this.height = parent ? parent.offsetHeight : 600;
    this.canvas.width = this.width;
    this.canvas.height = this.height;
  }

  init() {
    this.particles = [];
    for (let i = 0; i < this.options.particleCount; i++) {
      this.particles.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        vx: (Math.random() - 0.5) * this.options.speed,
        vy: (Math.random() - 0.5) * this.options.speed,
        radius: Math.random() * this.options.particleSize + 1,
      });
    }
  }

  animate() {
    this.ctx.clearRect(0, 0, this.width, this.height);
    this.updateParticles();
    this.drawConnections();
    this.drawParticles();
    requestAnimationFrame(() => this.animate());
  }

  updateParticles() {
    for (const p of this.particles) {
      p.x += p.vx;
      p.y += p.vy;

      // Bounce off edges
      if (p.x < 0 || p.x > this.width) p.vx *= -1;
      if (p.y < 0 || p.y > this.height) p.vy *= -1;

      // Mouse interaction
      if (this.mouse.x !== null) {
        const dx = p.x - this.mouse.x;
        const dy = p.y - this.mouse.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < this.mouse.radius) {
          const force = (this.mouse.radius - dist) / this.mouse.radius;
          p.vx += (dx / dist) * force * 0.5;
          p.vy += (dy / dist) * force * 0.5;
          // Clamp speed
          const speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
          if (speed > 2) { p.vx *= 0.9; p.vy *= 0.9; }
        }
      }
    }
  }

  drawParticles() {
    for (const p of this.particles) {
      this.ctx.beginPath();
      this.ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      this.ctx.fillStyle = this.options.particleColor;
      this.ctx.fill();
    }
  }

  drawConnections() {
    for (let i = 0; i < this.particles.length; i++) {
      for (let j = i + 1; j < this.particles.length; j++) {
        const dx = this.particles[i].x - this.particles[j].x;
        const dy = this.particles[i].y - this.particles[j].y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < this.options.connectDistance) {
          const opacity = 1 - dist / this.options.connectDistance;
          this.ctx.beginPath();
          this.ctx.moveTo(this.particles[i].x, this.particles[i].y);
          this.ctx.lineTo(this.particles[j].x, this.particles[j].y);
          this.ctx.strokeStyle = this.options.lineColor
            .replace('0.12', (opacity * 0.12).toFixed(2));
          this.ctx.lineWidth = 0.6;
          this.ctx.stroke();
        }
      }
    }
  }

  bindEvents() {
    const parent = this.canvas.parentElement;
    const moveHandler = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.mouse.x = e.clientX - rect.left;
      this.mouse.y = e.clientY - rect.top;
    };

    const leaveHandler = () => {
      this.mouse.x = null;
      this.mouse.y = null;
    };

    parent.addEventListener('mousemove', moveHandler);
    parent.addEventListener('mouseleave', leaveHandler);
    // Touch support
    parent.addEventListener('touchmove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.mouse.x = e.touches[0].clientX - rect.left;
      this.mouse.y = e.touches[0].clientY - rect.top;
    }, { passive: true });
    parent.addEventListener('touchend', leaveHandler);

    if (this.options.responsive) {
      window.addEventListener('resize', () => {
        this.resize();
        this.init();
      });
    }
  }
}

// ========== Scroll-triggered reveal animations ==========
function initScrollReveal() {
  const observerOptions = {
    root: null,
    rootMargin: '0px 0px -50px 0px',
    threshold: 0.1,
  };

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('revealed');
        observer.unobserve(entry.target);
      }
    });
  }, observerOptions);

  // Observe all elements with .reveal class
  document.querySelectorAll('.reveal').forEach(el => observer.observe(el));

  // Also observe dynamically added elements (mutation observer)
  const mutationObserver = new MutationObserver(() => {
    document.querySelectorAll('.reveal:not(.revealed)').forEach(el => observer.observe(el));
  });
  mutationObserver.observe(document.getElementById('main-content') || document.body, {
    childList: true, subtree: true,
  });
}

// ========== Initialize ==========
document.addEventListener('DOMContentLoaded', () => {
  // Init scroll reveal
  setTimeout(initScrollReveal, 200);
});

// Export to window
window.ParticleNetwork = ParticleNetwork;
window.initScrollReveal = initScrollReveal;
