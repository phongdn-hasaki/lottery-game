import React, { useEffect, useMemo, useRef, useState } from 'react'
import './App.css'

function App() {
  // Realtime state từ server (share cho tất cả viewer)
  const [currentNumber, setCurrentNumber] = useState(null)
  const [pickedNumbers, setPickedNumbers] = useState([])

  // UI/connection state
  const [connectionStatus, setConnectionStatus] = useState('connecting') // 'connecting' | 'connected' | 'error'

  // Game state từ server
  const [gameStatus, setGameStatus] = useState('idle') // 'idle' | 'playing' | 'ended'
  const [telegramOn, setTelegramOn] = useState(false)

  // Host state
  const [isHost, setIsHost] = useState(false)
  const [hostToken, setHostToken] = useState(null)
  const [hostError, setHostError] = useState('')
  const [isHostModalOpen, setIsHostModalOpen] = useState(false)
  const [hostPasswordInput, setHostPasswordInput] = useState('')
  const [hostNameInput, setHostNameInput] = useState('')
  const [currentHostName, setCurrentHostName] = useState('')
  const [isPicking, setIsPicking] = useState(false)
  const [isChangePassOpen, setIsChangePassOpen] = useState(false)
  const [newPasswordInput, setNewPasswordInput] = useState('')
  const [isChangingPass, setIsChangingPass] = useState(false)

  const maxNumber = 90

  const apiBase = import.meta.env.VITE_API_BASE || 'https://lottery-server-mqdy.onrender.com' || 'http://localhost:8080'

  // Load host token từ localStorage (nếu có)
  useEffect(() => {
    const savedToken = window.localStorage.getItem('lottery_host_token')
    if (savedToken) {
      setHostToken(savedToken)
      setIsHost(true)
    }
  }, [])

  // Host error -> auto ẩn sau 3s
  useEffect(() => {
    if (!hostError) return
    const id = setTimeout(() => setHostError(''), 3000)
    return () => clearTimeout(id)
  }, [hostError])

  // Kết nối SSE tới server Go
  useEffect(() => {
    const eventsUrl =
      import.meta.env.VITE_SSE_URL || `${apiBase.replace(/\/$/, '')}/events`
    const evtSource = new EventSource(eventsUrl)

    evtSource.onopen = () => {
      setConnectionStatus('connected')
    }

    evtSource.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data)
        const history = Array.isArray(data.history) ? data.history : []

        setCurrentNumber(data.currentNumber ?? null)
        setPickedNumbers(history)
        if (typeof data.status === 'string' && data.status.length > 0) {
          setGameStatus(data.status)
        } else if (history.length > 0) {
          setGameStatus('playing')
        } else {
          setGameStatus('idle')
        }
        if (typeof data.telegramEnabled === 'boolean') {
          setTelegramOn(data.telegramEnabled)
        }
        if (typeof data.hostName === 'string') {
          setCurrentHostName(data.hostName || '')
        }
        setConnectionStatus('connected')
      } catch (err) {
        console.error('Failed to parse SSE data', err)
      }
    }

    evtSource.onerror = (err) => {
      console.error('SSE connection error', err)
      setConnectionStatus('error')
    }

    return () => {
      evtSource.close()
    }
  }, [])
  const openHostModal = () => {
    setHostError('')
    setIsHostModalOpen(true)
  }

  const closeHostModal = () => {
    setIsHostModalOpen(false)
    setHostPasswordInput('')
    setHostNameInput('')
  }

  const handleBecomeHost = async () => {
    if (!hostNameInput.trim()) {
      setHostError('Vui lòng nhập tên host')
      return
    }
    if (!hostPasswordInput) {
      setHostError('Vui lòng nhập host password')
      return
    }

    try {
      const res = await fetch(
        `${apiBase.replace(/\/$/, '')}/host/login`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password: hostPasswordInput, name: hostNameInput.trim() }),
        }
      )

      if (!res.ok) {
        const text = await res.text()
        setHostError(text || 'Sai host password')
        return
      }

      const data = await res.json()
      if (data.token) {
        setHostToken(data.token)
        window.localStorage.setItem('lottery_host_token', data.token)
        setIsHost(true)
        if (data.hostName) {
          setCurrentHostName(data.hostName)
        } else {
          setCurrentHostName(hostNameInput.trim())
        }
        setHostError('')
        closeHostModal()
      } else {
        setHostError('Token không hợp lệ từ server')
      }
    } catch (err) {
      console.error('Host login error', err)
      setHostError('Lỗi kết nối server')
    }
  }

  const handleLeaveHost = async () => {
    const token = hostToken
    setIsHost(false)
    setHostToken(null)
    window.localStorage.removeItem('lottery_host_token')
    setHostError('')
    setIsChangePassOpen(false)
    setCurrentHostName('')

    if (!token) return

    try {
      const url = `${apiBase.replace(/\/$/, '')}/host/release`
      await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })
    } catch (err) {
      console.error('Release host error', err)
    }
  }

  const handlePickNumber = async () => {
    if (!isHost || !hostToken || gameStatus !== 'playing') return

    setIsPicking(true)
    setHostError('')

    try {
      const pickUrl =
        import.meta.env.VITE_PICK_URL || `${apiBase.replace(/\/$/, '')}/pick`
      const res = await fetch(pickUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${hostToken}`,
        },
      })

      if (!res.ok) {
        const text = await res.text()
        if (res.status === 401) {
          setHostError('Mất quyền host, vui lòng đăng nhập lại')
          handleLeaveHost()
        } else {
          setHostError(text || 'Không thể pick số mới')
        }
        return
      }

      // Trạng thái thật sẽ được cập nhật qua SSE; ở đây chỉ để log
      const data = await res.json()
      console.log('Picked number (host):', data.number)
    } catch (err) {
      console.error('Pick number error', err)
      setHostError('Lỗi kết nối server')
    } finally {
      setIsPicking(false)
    }
  }

  const handleEndGame = () => {
    if (!isHost || !hostToken) return

    const endUrl = `${apiBase.replace(/\/$/, '')}/game/end`
    fetch(endUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${hostToken}`,
      },
    }).catch((err) => {
      console.error('End game error', err)
    })
  }

  const handleResetGame = () => {
    if (!isHost || !hostToken) return

    const resetUrl = `${apiBase.replace(/\/$/, '')}/game/reset`
    fetch(resetUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${hostToken}`,
      },
    }).catch((err) => {
      console.error('Reset game error', err)
    })
  }

  const remainingCount = maxNumber - pickedNumbers.length

  // Danh sách card có sẵn cho user tải về (không phụ thuộc số quay)
  const cardNumbers = [
    1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26,
  ]

  const [isCardPanelOpen, setIsCardPanelOpen] = useState(false)
  const [selectedCardNumber, setSelectedCardNumber] = useState(cardNumbers[0])
  const [isCardFullOpen, setIsCardFullOpen] = useState(false)

  const fullImageRef = useRef(null)
  const fullCanvasRef = useRef(null)
  const isDrawingRef = useRef(false)
  const lastPointRef = useRef({ x: 0, y: 0 })
  const currentStrokeRef = useRef([])

  // Lịch sử strokes cho card hiện tại (mỗi stroke là mảng điểm {x,y})
  const [strokes, setStrokes] = useState([])
  const [redoStack, setRedoStack] = useState([])

  const selectedCardSrc = useMemo(
    () =>
      new URL(`../cards/${selectedCardNumber}.jpeg`, import.meta.url).href,
    [selectedCardNumber]
  )

  const storageKeyForCard = (n) => `lottery_card_marks_${n}`

  // Load strokes từ localStorage khi đổi card
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKeyForCard(selectedCardNumber))
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed)) {
          setStrokes(parsed)
          setRedoStack([])
          return
        }
      }
    } catch (e) {
      console.warn('Failed to load card strokes', e)
    }
    setStrokes([])
    setRedoStack([])
  }, [selectedCardNumber])

  // Vẽ lại tất cả strokes lên canvas hiện tại
  const redrawStrokes = (strokeList) => {
    const img = fullImageRef.current
    const canvas = fullCanvasRef.current
    if (!img || !canvas) return

    const rect = img.getBoundingClientRect()
    const dpr = window.devicePixelRatio || 1

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, rect.width, rect.height)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.lineWidth = 3
    ctx.strokeStyle = 'rgba(250, 84, 28, 0.9)'

    strokeList.forEach((stroke) => {
      if (!Array.isArray(stroke) || stroke.length < 2) return
      ctx.beginPath()
      ctx.moveTo(stroke[0].x, stroke[0].y)
      for (let i = 1; i < stroke.length; i += 1) {
        ctx.lineTo(stroke[i].x, stroke[i].y)
      }
      ctx.stroke()
    })
  }

  // Khởi tạo kích thước canvas khi mở fullscreen card và vẽ lại strokes
  useEffect(() => {
    if (!isCardFullOpen) return
    const img = fullImageRef.current
    const canvas = fullCanvasRef.current
    if (!img || !canvas) return

    const rect = img.getBoundingClientRect()
    const dpr = window.devicePixelRatio || 1

    canvas.width = rect.width * dpr
    canvas.height = rect.height * dpr
    canvas.style.width = `${rect.width}px`
    canvas.style.height = `${rect.height}px`

    redrawStrokes(strokes)
  }, [isCardFullOpen, selectedCardSrc])

  const startDrawing = (event) => {
    const canvas = fullCanvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top
    isDrawingRef.current = true
    lastPointRef.current = { x, y }
    currentStrokeRef.current = [{ x, y }]
  }

  const draw = (event) => {
    if (!isDrawingRef.current) return
    const canvas = fullCanvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const rect = canvas.getBoundingClientRect()
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top

    const { x: lastX, y: lastY } = lastPointRef.current
    ctx.beginPath()
    ctx.moveTo(lastX, lastY)
    ctx.lineTo(x, y)
    ctx.stroke()
    lastPointRef.current = { x, y }
    currentStrokeRef.current.push({ x, y })
  }

  const stopDrawing = () => {
    if (!isDrawingRef.current) return
    isDrawingRef.current = false

    if (currentStrokeRef.current.length > 1) {
      const next = [...strokes, currentStrokeRef.current]
      setStrokes(next)
      try {
        window.localStorage.setItem(
          storageKeyForCard(selectedCardNumber),
          JSON.stringify(next)
        )
      } catch (e) {
        console.warn('Failed to persist card strokes', e)
      }
      redrawStrokes(next)
      setRedoStack([])
    }
    currentStrokeRef.current = []
  }

  const clearDrawing = () => {
    const canvas = fullCanvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const rect = canvas.getBoundingClientRect()
    ctx.clearRect(0, 0, rect.width, rect.height)
    const next = []
    setStrokes(next)
    setRedoStack([])
    currentStrokeRef.current = []
    try {
      window.localStorage.removeItem(storageKeyForCard(selectedCardNumber))
    } catch (e) {
      console.warn('Failed to clear card strokes from storage', e)
    }
    redrawStrokes(next)
  }

  const handleUndoStroke = () => {
    if (strokes.length === 0) return
    const removed = strokes[strokes.length - 1]
    const next = strokes.slice(0, -1)
    setStrokes(next)
    setRedoStack((prev) => [...prev, removed])
    try {
      window.localStorage.setItem(
        storageKeyForCard(selectedCardNumber),
        JSON.stringify(next)
      )
    } catch (e) {
      console.warn('Failed to persist card strokes', e)
    }
    redrawStrokes(next)
  }

  const handleRedoStroke = () => {
    if (redoStack.length === 0) return
    const last = redoStack[redoStack.length - 1]
    const remaining = redoStack.slice(0, -1)
    const next = [...strokes, last]
    setRedoStack(remaining)
    setStrokes(next)
    try {
      window.localStorage.setItem(
        storageKeyForCard(selectedCardNumber),
        JSON.stringify(next)
      )
    } catch (e) {
      console.warn('Failed to persist card strokes', e)
    }
    redrawStrokes(next)
  }

  const handleToggleTelegram = async () => {
    if (!isHost || !hostToken) {
      setHostError('Chỉ host mới được bật/tắt Telegram')
      return
    }

    const next = !telegramOn
    try {
      const url = `${apiBase.replace(/\/$/, '')}/settings/telegram`
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${hostToken}`,
        },
        body: JSON.stringify({ enabled: next }),
      })

      if (!res.ok) {
        const text = await res.text()
        setHostError(text || 'Không thể cập nhật trạng thái Telegram')
        return
      }

      const data = await res.json().catch(() => null)
      if (data && typeof data.enabled === 'boolean') {
        setTelegramOn(data.enabled)
      } else {
        setTelegramOn(next)
      }
    } catch (err) {
      console.error('Toggle telegram error', err)
      setHostError('Lỗi kết nối server khi bật/tắt Telegram')
    }
  }

  const handleChangePassword = async () => {
    if (!isHost || !hostToken) {
      setHostError('Chỉ host mới được đổi password')
      return
    }
    if (!newPasswordInput || newPasswordInput.trim().length < 4) {
      setHostError('Password mới phải có ít nhất 4 ký tự')
      return
    }

    setIsChangingPass(true)
    try {
      const url = `${apiBase.replace(/\/$/, '')}/host/change-password`
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${hostToken}`,
        },
        body: JSON.stringify({ newPassword: newPasswordInput.trim() }),
      })

      if (!res.ok) {
        const text = await res.text()
        setHostError(text || 'Không thể đổi password')
        return
      }

      setIsChangePassOpen(false)
      setNewPasswordInput('')
      setHostError('Đã đổi host password (lưu trong memory server)')
    } catch (err) {
      console.error('Change password error', err)
      setHostError('Lỗi kết nối server khi đổi password')
    } finally {
      setIsChangingPass(false)
    }
  }

  // Ba số được gọi gần nhất theo thời gian
  const lastIndex = pickedNumbers.length - 1
  const lastNumber = lastIndex >= 0 ? pickedNumbers[lastIndex] : null
  const secondLastNumber = lastIndex >= 1 ? pickedNumbers[lastIndex - 1] : null
  const thirdLastNumber = lastIndex >= 2 ? pickedNumbers[lastIndex - 2] : null

  return (
    <div className="app">
      <div className="game-container">
        <div className="header-row">
          <h1 className="title">Lottery Number Game</h1>
          <div className="header-right">
            <div className="status-bar">
              <span
                className={`status-dot ${connectionStatus === 'connected'
                  ? 'status-ok'
                  : connectionStatus === 'connecting'
                    ? 'status-pending'
                    : 'status-error'
                  }`}
              />
              <span className="status-text">
                {connectionStatus === 'connected' && 'Server online'}
                {connectionStatus === 'connecting' && 'Connecting...'}
                {connectionStatus === 'error' && 'Disconnected'}
              </span>
              {currentHostName && (
                <span className="status-text host-name-label">Host: {currentHostName}</span>
              )}
            </div>
            <div className="host-actions">
              <button
                className="btn btn-host"
                onClick={isHost ? handleLeaveHost : openHostModal}
              >
                {isHost ? 'Drop host' : 'Take host'}
              </button>
              {isHost && (
                <>
                  <button
                    type="button"
                    className={`btn-ghost ${telegramOn ? 'btn-ghost-on' : ''}`}
                    onClick={handleToggleTelegram}
                  >
                    Telegram: {telegramOn ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    className="btn-link"
                    onClick={() => setIsChangePassOpen(true)}
                  >
                    Change pass
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {hostError && <div className="error-text">{hostError}</div>}

        <div className="controls">
          <button
            className="btn btn-start"
            onClick={() => {
              if (!isHost || !hostToken) {
                setHostError('Chỉ host mới được start game')
                return
              }
              const startUrl = `${apiBase.replace(/\/$/, '')}/game/start`
              fetch(startUrl, {
                method: 'POST',
                headers: {
                  Authorization: `Bearer ${hostToken}`,
                },
              }).catch((err) => {
                console.error('Start game error', err)
              })
            }}
            disabled={gameStatus === 'playing' || !isHost || connectionStatus !== 'connected'}
          >
            Start Game
          </button>

          <button
            className="btn btn-pick"
            onClick={handlePickNumber}
            disabled={
              !isHost ||
              gameStatus !== 'playing' ||
              remainingCount === 0 ||
              connectionStatus !== 'connected' ||
              isPicking
            }
          >
            {isPicking ? 'Picking...' : 'Pick Number'}
          </button>

          <button
            className="btn btn-end"
            onClick={handleEndGame}
            disabled={gameStatus !== 'playing' || !isHost}
          >
            End Game
          </button>
        </div>

        {gameStatus === 'playing' && (
          <div className="game-info">
            <p className="remaining">
              Remaining numbers: {remainingCount} / {maxNumber}
            </p>
            {currentNumber && (
              <div className="last-picked">
                <div className="last-picked-label">Last Picked</div>
                <div className="last-picked-number">{currentNumber}</div>
              </div>
            )}
          </div>
        )}

        {gameStatus === 'ended' && (
          <div className="game-ended">
            <p className="ended-message">Game Ended!</p>
            <p className="picked-count">
              Total numbers picked: {pickedNumbers.length}
            </p>
            {currentNumber && (
              <div className="last-picked" style={{ marginTop: 12 }}>
                <div className="last-picked-label">Last Picked</div>
                <div className="last-picked-number">{currentNumber}</div>
              </div>
            )}
            <button className="btn btn-reset" onClick={handleResetGame}>
              Back to idle
            </button>
          </div>
        )}

        {pickedNumbers.length > 0 && (
          <div className="picked-numbers-section">
            <h2 className="section-title">Picked Numbers</h2>

            {(lastNumber || secondLastNumber || thirdLastNumber) && (
              <div className="picked-legend">
                {lastNumber != null && (
                  <span className="legend-item">
                    <span className="legend-dot legend-dot-main" />
                    <span className="legend-text">Last: {lastNumber}</span>
                  </span>
                )}
                {secondLastNumber != null && (
                  <span className="legend-item">
                    <span className="legend-dot legend-dot-near" />
                    <span className="legend-text">2nd last: {secondLastNumber}</span>
                  </span>
                )}
                {thirdLastNumber != null && (
                  <span className="legend-item">
                    <span className="legend-dot legend-dot-near" />
                    <span className="legend-text">3rd last: {thirdLastNumber}</span>
                  </span>
                )}
              </div>
            )}

            <div className="picked-numbers-grid">
              {pickedNumbers
                .slice()
                .sort((a, b) => a - b)
                .map((number) => {
                  let extraClass = ''
                  if (number === lastNumber) {
                    extraClass = 'highlight-main'
                  } else if (number === secondLastNumber || number === thirdLastNumber) {
                    extraClass = 'highlight-near'
                  }
                  return (
                    <div
                      key={number}
                      className={`picked-number ${extraClass}`}
                    >
                      {number}
                    </div>
                  )
                })}
            </div>
          </div>
        )}

        {gameStatus === 'idle' && pickedNumbers.length === 0 && (
          <div className="welcome-message">
            <p>Click “Start Game” (as host) to begin.</p>
          </div>
        )}

        {/* Khu vực tải card cố định cho người chơi, mở/đóng bằng nút nhỏ để tránh rối UI */}
        <div className="card-pack-section">
          <button
            type="button"
            className="btn-card-toggle"
            onClick={() => setIsCardPanelOpen((open) => !open)}
            aria-expanded={isCardPanelOpen}
          >
            {isCardPanelOpen ? 'Hide card pack ▲' : 'Show card pack ▼'}
          </button>

          {isCardPanelOpen && (
            <div className="card-gallery">
              <div className="card-gallery-header">
                <span className="card-gallery-title">Card pack</span>
                <span className="card-gallery-subtitle">
                  Chọn số để xem thẻ, sau đó bấm Download nếu muốn lưu
                </span>
              </div>
              <div className="card-number-list">
                {cardNumbers.map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={`card-number-chip ${selectedCardNumber === n ? 'active' : ''}`}
                    onClick={() => setSelectedCardNumber(n)}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <div className="card-preview">
                <img
                  src={selectedCardSrc}
                  alt={`Card ${selectedCardNumber}`}
                  className="card-preview-img"
                  loading="lazy"
                  onClick={() => setIsCardFullOpen(true)}
                />
                <div className="card-preview-actions">
                  <span className="card-number-label">Card {selectedCardNumber}</span>
                  <a
                    href={selectedCardSrc}
                    download={`loto-card-${selectedCardNumber}.jpeg`}
                    className="card-download-link"
                  >
                    Download
                  </a>
                </div>
              </div>
            </div>
          )}
        </div>

        {isHostModalOpen && (
          <div className="modal-backdrop" onClick={closeHostModal}>
            <div
              className="modal"
              onClick={(e) => {
                e.stopPropagation()
              }}
            >
              <h2 className="modal-title">Host login</h2>
              <p className="modal-subtitle">
                Nhập tên & password để trở thành host. Chỉ 1 host active tại một thời điểm.
              </p>
              <input
                type="text"
                placeholder="Your name"
                value={hostNameInput}
                onChange={(e) => setHostNameInput(e.target.value)}
                className="host-input"
              />
              <input
                type="password"
                placeholder="Host password"
                value={hostPasswordInput}
                onChange={(e) => setHostPasswordInput(e.target.value)}
                className="host-input"
              />
              <div className="modal-actions">
                <button className="btn btn-end" onClick={closeHostModal}>
                  Cancel
                </button>
                <button className="btn btn-start" onClick={handleBecomeHost}>
                  Take host
                </button>
              </div>
            </div>
          </div>
        )}

        {isChangePassOpen && (
          <div className="modal-backdrop" onClick={() => setIsChangePassOpen(false)}>
            <div
              className="modal"
              onClick={(e) => {
                e.stopPropagation()
              }}
            >
              <h2 className="modal-title">Change host password</h2>
              <p className="modal-subtitle">
                Đổi password host (chỉ lưu trong memory, restart server sẽ quay về config).
              </p>
              <input
                type="password"
                placeholder="New host password"
                value={newPasswordInput}
                onChange={(e) => setNewPasswordInput(e.target.value)}
                className="host-input"
              />
              <div className="modal-actions">
                <button
                  className="btn btn-end"
                  onClick={() => setIsChangePassOpen(false)}
                  disabled={isChangingPass}
                >
                  Cancel
                </button>
                <button
                  className="btn btn-start"
                  onClick={handleChangePassword}
                  disabled={isChangingPass}
                >
                  {isChangingPass ? 'Saving…' : 'Save'}
                </button>
              </div>
            </div>
          </div>
        )}

        {isCardFullOpen && (
          <div
            className="card-fullscreen-backdrop"
            onClick={() => setIsCardFullOpen(false)}
          >
            <div
              className="card-fullscreen-content"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                className="card-fullscreen-close"
                onClick={() => setIsCardFullOpen(false)}
              >
                ×
              </button>
              <div className="card-fullscreen-draw">
                {(currentNumber || pickedNumbers.length > 0) && (
                  <div className="card-fullscreen-dashboard">
                    <div className="dash-label">Current</div>
                    <div className="dash-current">
                      {currentNumber != null ? currentNumber : '-'}
                    </div>
                    <div className="dash-history-label">Picked</div>
                    <div className="dash-history-list">
                      {pickedNumbers.slice(-6).join(', ') || '—'}
                    </div>
                  </div>
                )}
                <img
                  ref={fullImageRef}
                  src={selectedCardSrc}
                  alt={`Card ${selectedCardNumber}`}
                  className="card-fullscreen-img"
                />
                <canvas
                  ref={fullCanvasRef}
                  className="card-fullscreen-canvas"
                  onPointerDown={(e) => {
                    e.preventDefault()
                    startDrawing(e)
                  }}
                  onPointerMove={(e) => {
                    e.preventDefault()
                    draw(e)
                  }}
                  onPointerUp={stopDrawing}
                  onPointerLeave={stopDrawing}
                />
              </div>
              <div className="card-fullscreen-caption">
                <span>Card {selectedCardNumber}</span>
                <div className="card-fullscreen-tools">
                  <button
                    type="button"
                    className="btn-clear-drawing"
                    onClick={handleUndoStroke}
                    disabled={strokes.length === 0}
                  >
                    Undo
                  </button>
                  <button
                    type="button"
                    className="btn-clear-drawing"
                    onClick={handleRedoStroke}
                    disabled={redoStack.length === 0}
                  >
                    Redo
                  </button>
                  <button
                    type="button"
                    className="btn-clear-drawing"
                    onClick={clearDrawing}
                  >
                    Clear
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default App
