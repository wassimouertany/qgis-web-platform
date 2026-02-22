import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, API_URL } from '../api/axios'
import { useAuth } from '../context/AuthContext'
import './Dashboard.css'

function Dashboard() {
  const [maps, setMaps] = useState([])
  const [selectedMap, setSelectedMap] = useState(null)
  const [uploadFile, setUploadFile] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState(null)
  const [guestUsername, setGuestUsername] = useState('')
  const [guestPassword, setGuestPassword] = useState('')
  const [creatingGuest, setCreatingGuest] = useState(false)
  const [guestError, setGuestError] = useState(null)
  const [users, setUsers] = useState([])

  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const isAdmin = user?.role === 'admin'

  const fetchMaps = async () => {
    try {
      setError(null)
      const { data } = await api.get('/api/maps')
      setMaps(data)
    } catch (err) {
      if (err.response?.status === 401) {
        logout()
        navigate('/login')
      } else {
        setError('Erreur lors du chargement des cartes')
        console.error(err)
      }
    }
  }

  const fetchUsers = async () => {
    try {
      const { data } = await api.get('/api/auth/users')
      setUsers(data)
    } catch (err) {
      if (err.response?.status === 401 || err.response?.status === 403) {
        logout()
        navigate('/login')
      }
    }
  }

  useEffect(() => {
    fetchMaps()
  }, [])

  useEffect(() => {
    if (isAdmin) fetchUsers()
  }, [isAdmin])

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  const handleUpload = async (e) => {
    e.preventDefault()
    if (!uploadFile) return

    setUploading(true)
    setError(null)
    const formData = new FormData()
    formData.append('file', uploadFile)

    try {
      await api.post('/api/maps/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      setUploadFile(null)
      e.target.reset()
      fetchMaps()
    } catch (err) {
      if (err.response?.status === 401 || err.response?.status === 403) {
        logout()
        navigate('/login')
      } else {
        setError(err.response?.data?.error || "Erreur lors de l'upload")
        console.error(err)
      }
    } finally {
      setUploading(false)
    }
  }

  const handleDelete = async (e, mapId) => {
    e.stopPropagation()
    if (!confirm('Supprimer cette carte ?')) return

    try {
      await api.delete(`/api/maps/${mapId}`)
      if (selectedMap?._id === mapId) setSelectedMap(null)
      fetchMaps()
    } catch (err) {
      if (err.response?.status === 401 || err.response?.status === 403) {
        logout()
        navigate('/login')
      } else {
        setError(err.response?.data?.error || 'Erreur lors de la suppression')
      }
    }
  }

  const handleCreateGuest = async (e) => {
    e.preventDefault()
    if (!guestUsername || !guestPassword) return

    setCreatingGuest(true)
    setGuestError(null)
    try {
      await api.post('/api/auth/create-guest', {
        username: guestUsername,
        password: guestPassword,
      })
      setGuestUsername('')
      setGuestPassword('')
      e.target.reset()
      fetchUsers()
    } catch (err) {
      setGuestError(err.response?.data?.error || 'Erreur lors de la création')
    } finally {
      setCreatingGuest(false)
    }
  }

  const handleDeleteUser = async (e, userId) => {
    e.stopPropagation()
    if (!confirm('Supprimer cet utilisateur ?')) return

    try {
      await api.delete(`/api/auth/users/${userId}`)
      setUsers((prev) => prev.filter((u) => u._id !== userId))
    } catch (err) {
      if (err.response?.status === 401 || err.response?.status === 403) {
        logout()
        navigate('/login')
      } else {
        setGuestError(err.response?.data?.error || 'Erreur lors de la suppression')
      }
    }
  }

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <header className="sidebar-header">
          <span className="user-info">{user?.username} ({user?.role})</span>
          <button type="button" className="btn-logout" onClick={handleLogout}>
            Se déconnecter
          </button>
        </header>

        {isAdmin && (
          <section className="sidebar-section">
            <h2>Upload</h2>
            <form onSubmit={handleUpload} className="upload-form">
              <input
                type="file"
                accept=".zip"
                onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                disabled={uploading}
              />
              <button type="submit" disabled={!uploadFile || uploading}>
                {uploading ? 'Envoi et décompression...' : 'Envoyer'}
              </button>
              {uploading && <p className="uploading">Chargement en cours...</p>}
            </form>
          </section>
        )}

        <section className="sidebar-section">
          <h2>Cartes</h2>
          {error && <p className="error">{error}</p>}
          <ul className="maps-list">
            {maps.map((map) => (
              <li
                key={map._id}
                className={selectedMap?._id === map._id ? 'selected' : ''}
                onClick={() => setSelectedMap(map)}
              >
                <span className="map-title">{map.title}</span>
                {isAdmin && (
                  <button
                    type="button"
                    className="btn-delete"
                    onClick={(e) => handleDelete(e, map._id)}
                    title="Supprimer"
                  >
                    Supprimer
                  </button>
                )}
              </li>
            ))}
          </ul>
          {maps.length === 0 && !error && (
            <p className="empty">Aucune carte</p>
          )}
        </section>

        {isAdmin && (
          <section className="sidebar-section">
            <h2>Créer un Guest</h2>
            <form onSubmit={handleCreateGuest} className="guest-form">
              <input
                type="text"
                placeholder="Username"
                value={guestUsername}
                onChange={(e) => setGuestUsername(e.target.value)}
                required
              />
              <input
                type="password"
                placeholder="Password"
                value={guestPassword}
                onChange={(e) => setGuestPassword(e.target.value)}
                required
              />
              {guestError && <p className="error">{guestError}</p>}
              <button type="submit" disabled={creatingGuest}>
                {creatingGuest ? 'Création...' : 'Créer'}
              </button>
            </form>

            <h3 className="users-list-title">Gestion des utilisateurs</h3>
            <ul className="users-list">
              {users.map((u) => (
                <li key={u._id} className="user-item">
                  <span>{u.username} ({u.role})</span>
                  {u._id !== user?._id && (
                    <button
                      type="button"
                      className="btn-delete"
                      onClick={(e) => handleDeleteUser(e, u._id)}
                    >
                      Supprimer
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
      </aside>

      <main className="main-content">
        {selectedMap ? (
          <iframe
            src={API_URL + selectedMap.url}
            title={selectedMap.title}
            width="100%"
            height="100%"
            style={{ border: 'none' }}
            className="map-frame"
          />
        ) : (
          <div className="placeholder">
            <p>Sélectionnez une carte dans la liste</p>
          </div>
        )}
      </main>
    </div>
  )
}

export default Dashboard
