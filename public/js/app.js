const API_URL = '/expenses';

const form = document.getElementById('expenseForm');
const amountInput = document.getElementById('expenseamount');
const descriptionInput = document.getElementById('description');
const categorySelect = document.getElementById('category');
const submitBtn = form.querySelector('button[type="submit"]');
const parentNode = document.getElementById('listOfExpenses');

let editingId = null;

async function request(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || `Request failed (${res.status})`);
  }
  return res.status === 204 ? null : res.json();
}

window.addEventListener('DOMContentLoaded', async () => {
  try {
    const expenses = await request(API_URL);
    expenses.forEach(showExpenseOnScreen);
  } catch (err) {
    alert(`Could not load expenses: ${err.message}`);
  }
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();

  const amount = amountInput.value.trim();
  const description = descriptionInput.value.trim();
  const category = categorySelect.value;

  if (!amount || !description) return;

  const payload = JSON.stringify({ amount, description, category });

  try {
    if (editingId) {
      const updated = await request(`${API_URL}/${editingId}`, { method: 'PUT', body: payload });
      showExpenseOnScreen(updated);
    } else {
      const created = await request(API_URL, { method: 'POST', body: payload });
      showExpenseOnScreen(created);
    }
    resetForm();
  } catch (err) {
    alert(`Could not save expense: ${err.message}`);
  }
});

function resetForm() {
  editingId = null;
  submitBtn.textContent = 'Add Expense';
  amountInput.value = '';
  descriptionInput.value = '';
  categorySelect.value = 'fuel';
  amountInput.focus();
}

function showExpenseOnScreen(expense) {
  const liId = `expense-${expense.id}`;
  const li = document.createElement('li');
  li.id = liId;
  li.appendChild(document.createTextNode(`${expense.amount} - ${expense.category} - ${expense.description} `));

  const deleteBtn = document.createElement('button');
  deleteBtn.type = 'button';
  deleteBtn.className = 'expense-btn';
  deleteBtn.textContent = 'Delete Expense';
  deleteBtn.onclick = async () => {
    try {
      await request(`${API_URL}/${expense.id}`, { method: 'DELETE' });
      li.remove();
      if (editingId === expense.id) resetForm();
    } catch (err) {
      alert(`Could not delete expense: ${err.message}`);
    }
  };

  const editBtn = document.createElement('button');
  editBtn.type = 'button';
  editBtn.className = 'expense-btn';
  editBtn.textContent = 'Edit Expense';
  editBtn.onclick = () => {
    editingId = expense.id;
    amountInput.value = expense.amount;
    descriptionInput.value = expense.description;
    categorySelect.value = expense.category;
    submitBtn.textContent = 'Update Expense';
    amountInput.focus();
  };

  li.appendChild(deleteBtn);
  li.appendChild(editBtn);

  const existing = document.getElementById(liId);
  if (existing) {
    existing.replaceWith(li);
  } else {
    parentNode.appendChild(li);
  }
}
