const pageSize = 10;

export function createPagination(controls, render) {
  const previous = controls.querySelector('[data-previous]');
  const next = controls.querySelector('[data-next]');
  const status = controls.querySelector('[data-page]');
  let page = 1;

  previous.addEventListener('click', () => {
    page -= 1;
    render();
    if (previous.disabled) next.focus();
  });

  next.addEventListener('click', () => {
    page += 1;
    render();
    if (next.disabled) previous.focus();
  });

  return {
    reset() {
      page = 1;
    },
    slice(items) {
      const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
      page = Math.min(page, pageCount);
      controls.hidden = pageCount === 1;
      previous.disabled = page === 1;
      next.disabled = page === pageCount;
      status.textContent = controls.hidden ? '' : 'Page ' + page + ' of ' + pageCount;
      const start = (page - 1) * pageSize;
      return items.slice(start, start + pageSize);
    }
  };
}
