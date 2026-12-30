// Light scroll reveals for the marketing page.
const nodes = document.querySelectorAll('.section, .finale-inner, .map-rail, .monster-list, .shot-grid');
for (const node of nodes) node.classList.add('reveal');

if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-in');
        io.unobserve(entry.target);
      }
    }
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
  for (const node of nodes) io.observe(node);
} else {
  for (const node of nodes) node.classList.add('is-in');
}
