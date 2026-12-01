import express from 'express';
import fs from 'fs/promises';
import path from 'path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const router = express.Router();
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const dataFile = path.join(__dirname, '../data/todos.json');

// Serialize read-modify-write operations so concurrent requests cannot
// overwrite each other's changes.
let operationQueue = Promise.resolve();
function withLock(task) {
  const run = operationQueue.then(() => task(), () => task());
  operationQueue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

async function readTodos() {
  try {
    const data = await fs.readFile(dataFile, 'utf-8');
    const parsed = JSON.parse(data);
    if (!Array.isArray(parsed)) {
      throw new Error('Todo data must be an array');
    }
    return parsed;
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      return [];
    }
    throw err;
  }
}

async function writeTodos(todos) {
  await fs.mkdir(path.dirname(dataFile), { recursive: true });
  await fs.writeFile(dataFile, JSON.stringify(todos, null, 2));
}

// GET all todos
router.get('/', async (req, res) => {
  try {
    const todos = await readTodos();
    res.json(todos);
  } catch {
    res.status(500).json({ error: 'Failed to fetch todos' });
  }
});

// POST create a new todo
router.post('/', async (req, res) => {
  try {
    const result = await withLock(async () => {
      const { title, description } = req.body || {};

      if (typeof title !== 'string' || !title.trim()) {
        const error = new Error('Title is required');
        error.status = 400;
        throw error;
      }

      const todos = await readTodos();
      const newTodo = {
        id: randomUUID(),
        title: title.trim(),
        description: typeof description === 'string' ? description.trim() : '',
        completed: false,
        createdAt: new Date().toISOString(),
      };

      todos.push(newTodo);
      await writeTodos(todos);
      return newTodo;
    });

    res.status(201).json(result);
  } catch (err) {
    if (err && err.status === 400) {
      return res.status(400).json({ error: err.message });
    }
    res.status(500).json({ error: 'Failed to create todo' });
  }
});

// PUT update a todo
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { title, description, completed } = req.body || {};

    const result = await withLock(async () => {
      if (title !== undefined) {
        if (typeof title !== 'string' || !title.trim()) {
          const error = new Error('Title is required');
          error.status = 400;
          throw error;
        }
      }
      if (description !== undefined && typeof description !== 'string') {
        const error = new Error('Description must be a string');
        error.status = 400;
        throw error;
      }
      if (completed !== undefined && typeof completed !== 'boolean') {
        const error = new Error('Completed must be a boolean');
        error.status = 400;
        throw error;
      }

      const todos = await readTodos();
      const todoIndex = todos.findIndex((t) => t.id === id);

      if (todoIndex === -1) {
        const error = new Error('Todo not found');
        error.status = 404;
        throw error;
      }

      const updatedTodo = {
        ...todos[todoIndex],
        ...(title !== undefined && { title: title.trim() }),
        ...(description !== undefined && { description: description.trim() }),
        ...(completed !== undefined && { completed }),
      };

      todos[todoIndex] = updatedTodo;
      await writeTodos(todos);
      return updatedTodo;
    });

    res.json(result);
  } catch (err) {
    if (err && err.status === 400) {
      return res.status(400).json({ error: err.message });
    }
    if (err && err.status === 404) {
      return res.status(404).json({ error: err.message });
    }
    res.status(500).json({ error: 'Failed to update todo' });
  }
});

// DELETE a todo
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const deletedTodo = await withLock(async () => {
      const todos = await readTodos();
      const todoIndex = todos.findIndex((t) => t.id === id);

      if (todoIndex === -1) {
        const error = new Error('Todo not found');
        error.status = 404;
        throw error;
      }

      const [removed] = todos.splice(todoIndex, 1);
      await writeTodos(todos);
      return removed;
    });

    res.json(deletedTodo);
  } catch (err) {
    if (err && err.status === 404) {
      return res.status(404).json({ error: err.message });
    }
    res.status(500).json({ error: 'Failed to delete todo' });
  }
});

export default router;