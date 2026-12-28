import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { loadFamily } from './storage'
import './styles.css'

const root = createRoot(document.getElementById('root')!)

loadFamily().then(
  (family) =>
    root.render(
      <StrictMode>
        <App initial={family} />
      </StrictMode>,
    ),
  (e) => {
    console.error(e)
    root.render(<p className="notice" role="alert">Не вдалося прочитати дерево. Перевірте файл data/family.json.</p>)
  },
)
