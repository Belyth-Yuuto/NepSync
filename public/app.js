const list = document.querySelector('#item-list');
const form = document.querySelector('#add-form');
const input = document.querySelector('#item-input');

function render(items) {
  list.replaceChildren(
    ...items.map((item) => {
      const li = document.createElement('li');
      li.textContent = item;
      return li;
    }),
  );
}

const initial = await fetch('/api/status').then((res) => res.json());
render(initial.items);

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const res = await fetch('/api/items', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: input.value }),
  });
  if (res.ok) {
    const data = await res.json();
    render(data.items);
    input.value = '';
  }
});
