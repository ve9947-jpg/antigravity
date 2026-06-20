// State Management
let courses = [];
let assignments = [];
let selectedCourseName = null; // null means 'All'
let statusFilter = 'all'; // 'all', 'pending', 'completed'
const expandedAssignmentIds = new Set();

// UI Elements
const courseListEl = document.getElementById('course-list');
const btnAllCourses = document.getElementById('btn-all-courses');
const btnRefreshCourses = document.getElementById('btn-refresh-courses');
const allCountBadge = document.getElementById('all-count-badge');
const countAllEl = document.getElementById('count-all');
const countPendingEl = document.getElementById('count-pending');
const countCompletedEl = document.getElementById('count-completed');

const selectedFilterTitle = document.getElementById('selected-filter-title');
const selectedCourseInfo = document.getElementById('selected-course-info');

const tabAll = document.getElementById('tab-all');
const tabPending = document.getElementById('tab-pending');
const tabCompleted = document.getElementById('tab-completed');

const assignmentListEl = document.getElementById('assignment-list');

const addAssignmentPanel = document.getElementById('add-assignment-panel');
const btnOpenAddPanel = document.getElementById('btn-open-add-panel');
const btnCloseAddPanel = document.getElementById('btn-close-add-panel');
const btnCancelAdd = document.getElementById('btn-cancel-add');
const addAssignmentForm = document.getElementById('add-assignment-form');

const formCourseSelect = document.getElementById('form-course-select');
const formTitle = document.getElementById('form-title');
const formDeadline = document.getElementById('form-deadline');
const formContent = document.getElementById('form-content');

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
  setupEventListeners();
  loadAllData();
});

// Event Listeners Setup
function setupEventListeners() {
  // Course selection in Sidebar
  btnAllCourses.addEventListener('click', () => {
    selectCourse(null);
  });

  // Manual refresh of courses.csv from server
  btnRefreshCourses.addEventListener('click', () => {
    const originalText = btnRefreshCourses.textContent;
    btnRefreshCourses.textContent = '⏳';
    btnRefreshCourses.disabled = true;
    
    loadAllData().then(() => {
      setTimeout(() => {
        btnRefreshCourses.textContent = originalText;
        btnRefreshCourses.disabled = false;
      }, 500);
    }).catch(err => {
      console.error(err);
      btnRefreshCourses.textContent = originalText;
      btnRefreshCourses.disabled = false;
      alert('과목 목록을 불러오지 못했습니다.');
    });
  });

  // Status Filter Tabs
  const tabs = [tabAll, tabPending, tabCompleted];
  tabs.forEach(tab => {
    tab.addEventListener('click', (e) => {
      tabs.forEach(t => t.classList.remove('active'));
      const activeTab = e.currentTarget;
      activeTab.classList.add('active');
      statusFilter = activeTab.dataset.filter;
      renderAssignments();
    });
  });

  // Open/Close Add Panel
  btnOpenAddPanel.addEventListener('click', () => {
    addAssignmentPanel.classList.remove('hidden');
    // Pre-select current active course in form if applicable
    if (selectedCourseName) {
      formCourseSelect.value = selectedCourseName;
    } else {
      formCourseSelect.selectedIndex = 0;
    }
    // Set default deadline to tomorrow 23:59
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(23, 59, 0, 0);
    // Format to YYYY-MM-DDTHH:mm
    const tzOffset = tomorrow.getTimezoneOffset() * 60000;
    const localISOTime = (new Date(tomorrow - tzOffset)).toISOString().slice(0, 16);
    formDeadline.value = localISOTime;
  });

  const closePanel = () => {
    addAssignmentPanel.classList.add('hidden');
    addAssignmentForm.reset();
  };

  btnCloseAddPanel.addEventListener('click', closePanel);
  btnCancelAdd.addEventListener('click', closePanel);

  // Form Submit (Add Assignment)
  addAssignmentForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const courseName = formCourseSelect.value;
    const title = formTitle.value.trim();
    const deadline = formDeadline.value;
    const content = formContent.value.trim();

    if (!courseName) {
      alert('과목을 선택해주세요.');
      return;
    }
    if (!title) {
      alert('과제 제목을 입력해주세요.');
      return;
    }
    if (!deadline) {
      alert('마감 일시를 선택해주세요.');
      return;
    }

    const newAssignment = {
      id: Date.now().toString(),
      courseName,
      title,
      deadline,
      content,
      completed: false,
      createdAt: new Date().toISOString()
    };

    assignments.push(newAssignment);
    const saveResult = saveAssignmentsData(assignments);
    
    if (saveResult.success) {
      closePanel();
      renderAssignments();
      updateBadges();
    } else {
      alert('과제 저장에 실패했습니다.');
    }
  });
}

// Simple robust CSV parser for the browser
function parseCSV(content) {
  const lines = content.split(/\r?\n/);
  const result = [];
  if (lines.length === 0) return result;

  const headers = [];
  const firstLine = lines[0].trim();
  if (!firstLine) return result;

  // Split header
  const rawHeaders = firstLine.split(',');
  headers.push(...rawHeaders.map(h => h.trim().replace(/^["']|["']$/g, '')));

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    const values = [];
    let currentVal = '';
    let insideQuote = false;
    for (let j = 0; j < line.length; j++) {
      const char = line[j];
      if (char === '"' || char === "'") {
        insideQuote = !insideQuote;
      } else if (char === ',' && !insideQuote) {
        values.push(currentVal.trim().replace(/^["']|["']$/g, ''));
        currentVal = '';
      } else {
        currentVal += char;
      }
    }
    values.push(currentVal.trim().replace(/^["']|["']$/g, ''));

    const obj = {};
    headers.forEach((header, index) => {
      const value = values[index] || '';
      obj[header] = value;
      
      if (header === '과목명') obj.courseName = value;
      if (header === '교수명') obj.professor = value;
      if (header === '수업요일') obj.classDays = value;
    });
    result.push(obj);
  }
  return result;
}

// Browser implementation of load/save
async function fetchCourses() {
  try {
    // Fetch courses.csv from the same folder/origin
    const response = await fetch('courses.csv');
    if (!response.ok) {
      throw new Error('courses.csv fetch failed');
    }
    const text = await response.text();
    return parseCSV(text);
  } catch (error) {
    console.error('Error fetching courses CSV:', error);
    // Return mock fallback if fetch fails (e.g. if loaded directly via file://)
    return [
      { courseName: '컴퓨터구조', professor: '김태형 교수', classDays: '월/수' },
      { courseName: '자료구조', professor: '이민호 교수', classDays: '화/목' },
      { courseName: '알고리즘', professor: '박수진 교수', classDays: '금' }
    ];
  }
}

function loadAssignmentsData() {
  try {
    const content = localStorage.getItem('ku_assignments');
    return JSON.parse(content || '[]');
  } catch (error) {
    console.error('Error reading localStorage assignments:', error);
    return [];
  }
}

function saveAssignmentsData(data) {
  try {
    localStorage.setItem('ku_assignments', JSON.stringify(data));
    return { success: true };
  } catch (error) {
    console.error('Error saving assignments to localStorage:', error);
    return { success: false, error: error.message };
  }
}

// Load both Courses and Assignments
async function loadAllData() {
  try {
    courses = await fetchCourses();
    assignments = loadAssignmentsData();
    
    renderCourseList();
    renderCourseDropdown();
    renderAssignments();
    updateBadges();
  } catch (error) {
    console.error('Error loading data:', error);
  }
}

// Render the course list on the sidebar
function renderCourseList() {
  courseListEl.innerHTML = '';
  
  if (courses.length === 0) {
    courseListEl.innerHTML = '<div class="course-item" style="color: var(--text-muted); font-size:12px; cursor:default;">과목 없음 (csv를 업로드하세요)</div>';
    return;
  }

  courses.forEach(course => {
    const courseBtn = document.createElement('button');
    courseBtn.className = 'course-item';
    if (selectedCourseName === course.courseName) {
      courseBtn.classList.add('active');
    }

    // Display Course Name and details
    courseBtn.innerHTML = `
      <span class="course-name">${escapeHtml(course.courseName)}</span>
      <span class="course-meta">
        <span>${escapeHtml(course.professor)}</span>
        <span>${escapeHtml(course.classDays)}</span>
      </span>
    `;

    courseBtn.addEventListener('click', () => {
      selectCourse(course.courseName);
    });

    courseListEl.appendChild(courseBtn);
  });
}

// Render dropdown courses selection in add form
function renderCourseDropdown() {
  formCourseSelect.innerHTML = '<option value="" disabled selected>과목을 선택하세요</option>';
  
  courses.forEach(course => {
    const option = document.createElement('option');
    option.value = course.courseName;
    option.textContent = course.courseName;
    formCourseSelect.appendChild(option);
  });
}

// Select a course to filter
function selectCourse(courseName) {
  selectedCourseName = courseName;
  
  if (selectedCourseName === null) {
    btnAllCourses.classList.add('active');
    const items = courseListEl.querySelectorAll('.course-item');
    items.forEach(item => item.classList.remove('active'));
    
    selectedFilterTitle.textContent = '전체 과제';
    selectedCourseInfo.textContent = '모든 과목의 과제 일정을 확인합니다.';
  } else {
    btnAllCourses.classList.remove('active');
    renderCourseList(); 
    
    const selectedCourse = courses.find(c => c.courseName === courseName);
    if (selectedCourse) {
      selectedFilterTitle.textContent = selectedCourse.courseName;
      selectedCourseInfo.textContent = `${selectedCourse.professor} 교수 | 수업 요일: ${selectedCourse.classDays}`;
    } else {
      selectedFilterTitle.textContent = courseName;
      selectedCourseInfo.textContent = '등록된 과목';
    }
  }

  renderAssignments();
}

// Calculate D-Day and deadline texts
function getDeadlineInfo(deadlineStr, completed) {
  if (completed) {
    return {
      text: '완료됨',
      className: 'badge-success',
      cardClass: 'completed'
    };
  }

  const now = new Date();
  const deadline = new Date(deadlineStr);
  
  const targetDate = new Date(deadline.getFullYear(), deadline.getMonth(), deadline.getDate());
  const todayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dateDiff = Math.floor((targetDate - todayDate) / (1000 * 60 * 60 * 24));
  
  const diffTime = deadline - now;
  
  if (diffTime < 0) {
    return {
      text: `마감 기한 지남 (D+${Math.abs(dateDiff)})`,
      className: 'badge-danger',
      cardClass: 'due-urgent'
    };
  }

  const diffHours = Math.floor(diffTime / (1000 * 60 * 60));
  const diffMinutes = Math.floor((diffTime % (1000 * 60 * 60)) / (1000 * 60));

  let timeString = '';
  if (diffHours >= 24) {
    const days = Math.floor(diffHours / 24);
    const hours = diffHours % 24;
    timeString = `${days}일 ${hours}시간 남음`;
  } else if (diffHours > 0) {
    timeString = `${diffHours}시간 ${diffMinutes}분 남음`;
  } else {
    timeString = `${diffMinutes}분 남음`;
  }

  let dDayText = '';
  let className = '';
  let cardClass = '';

  if (dateDiff === 0) {
    dDayText = `D-Day (오늘 마감 - ${timeString})`;
    className = 'badge-danger';
    cardClass = 'due-urgent';
  } else if (dateDiff === 1) {
    dDayText = `D-1 (${timeString})`;
    className = 'badge-danger';
    cardClass = 'due-urgent';
  } else if (dateDiff <= 3) {
    dDayText = `D-${dateDiff} (${timeString})`;
    className = 'badge-warning';
    cardClass = 'due-warning';
  } else {
    dDayText = `D-${dateDiff} (${timeString})`;
    className = 'badge-normal';
    cardClass = 'due-normal';
  }

  return {
    text: dDayText,
    className: className,
    cardClass: cardClass
  };
}

// Format the date/time display
function formatDeadlineDisplay(deadlineStr) {
  const date = new Date(deadlineStr);
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const mins = String(date.getMinutes()).padStart(2, '0');
  
  const weekDays = ['일', '월', '화', '수', '목', '금', '토'];
  const day = weekDays[date.getDay()];

  return `${yyyy}.${mm}.${dd}(${day}) ${hours}:${mins}`;
}

// Render assignments list based on filters
function renderAssignments() {
  assignmentListEl.innerHTML = '';

  let filtered = assignments;
  
  if (selectedCourseName !== null) {
    filtered = filtered.filter(a => a.courseName === selectedCourseName);
  }

  if (statusFilter === 'pending') {
    filtered = filtered.filter(a => !a.completed);
  } else if (statusFilter === 'completed') {
    filtered = filtered.filter(a => a.completed);
  }

  filtered.sort((a, b) => {
    if (a.completed !== b.completed) {
      return a.completed ? 1 : -1;
    }
    return new Date(a.deadline) - new Date(b.deadline);
  });

  if (filtered.length === 0) {
    renderEmptyState();
    return;
  }

  filtered.forEach(assignment => {
    const deadlineInfo = getDeadlineInfo(assignment.deadline, assignment.completed);
    const card = document.createElement('div');
    card.className = `assignment-card ${deadlineInfo.cardClass}`;
    card.dataset.id = assignment.id;

    const isExpanded = expandedAssignmentIds.has(assignment.id);

    card.innerHTML = `
      <div class="card-main">
        <label class="checkbox-container">
          <input type="checkbox" ${assignment.completed ? 'checked' : ''}>
          <span class="checkmark"></span>
        </label>
        
        <div class="card-content">
          <div class="card-top">
            <span class="course-badge">${escapeHtml(assignment.courseName)}</span>
            <span class="deadline-indicator ${deadlineInfo.className}">
              <span>⏱️</span> ${deadlineInfo.text}
            </span>
          </div>
          
          <h3 class="card-title">${escapeHtml(assignment.title)}</h3>
          
          <div class="card-meta">
            <span>마감일: ${formatDeadlineDisplay(assignment.deadline)}</span>
          </div>
        </div>

        <div class="card-actions">
          <button class="btn-icon btn-toggle-details" title="상세 설명 보기">
            ${isExpanded ? '▲' : '▼'}
          </button>
          <button class="btn-icon btn-delete" title="과제 삭제">
            🗑️
          </button>
        </div>
      </div>
      
      <div class="card-details ${isExpanded ? '' : 'hidden'}">
        ${assignment.content ? escapeHtml(assignment.content) : '<span style="color:var(--text-muted); font-style:italic;">상세 내용이 없습니다.</span>'}
      </div>
    `;

    const checkbox = card.querySelector('input[type="checkbox"]');
    checkbox.addEventListener('change', (e) => {
      const completed = e.target.checked;
      toggleAssignmentCompletion(assignment.id, completed);
    });

    const toggleBtn = card.querySelector('.btn-toggle-details');
    toggleBtn.addEventListener('click', () => {
      toggleAssignmentDetails(assignment.id);
    });

    const deleteBtn = card.querySelector('.btn-delete');
    deleteBtn.addEventListener('click', () => {
      if (confirm(`'${assignment.title}' 과제를 삭제하시겠습니까?`)) {
        deleteAssignment(assignment.id);
      }
    });

    assignmentListEl.appendChild(card);
  });
}

function renderEmptyState() {
  let title = '등록된 과제가 없습니다';
  let desc = '새로운 과제를 등록하여 일정을 관리해 보세요!';
  let icon = '🎉';

  if (statusFilter === 'pending') {
    title = '진행 중인 과제가 없습니다';
    desc = '모든 과제를 완료하셨네요! 대단합니다.';
    icon = '🏆';
  } else if (statusFilter === 'completed') {
    title = '완료된 과제가 없습니다';
    desc = '완료한 과제를 체크하여 목록에 기록해 보세요.';
    icon = '📝';
  }

  assignmentListEl.innerHTML = `
    <div class="empty-state">
      <div class="icon">${icon}</div>
      <h3>${title}</h3>
      <p>${desc}</p>
    </div>
  `;
}

// Toggle completion state in assignments list
function toggleAssignmentCompletion(id, completed) {
  const index = assignments.findIndex(a => a.id === id);
  if (index !== -1) {
    assignments[index].completed = completed;
    const saveResult = saveAssignmentsData(assignments);
    if (saveResult.success) {
      renderAssignments();
      updateBadges();
    } else {
      alert('완료 상태 업데이트 실패');
    }
  }
}

// Toggle expanded state of card details
function toggleAssignmentDetails(id) {
  if (expandedAssignmentIds.has(id)) {
    expandedAssignmentIds.delete(id);
  } else {
    expandedAssignmentIds.add(id);
  }
  renderAssignments();
}

// Delete an assignment
function deleteAssignment(id) {
  assignments = assignments.filter(a => a.id !== id);
  expandedAssignmentIds.delete(id);
  const saveResult = saveAssignmentsData(assignments);
  if (saveResult.success) {
    renderAssignments();
    updateBadges();
  } else {
    alert('과제 삭제 실패');
  }
}

// Update badges counts in UI
function updateBadges() {
  const total = assignments.length;
  
  let filteredList = assignments;
  if (selectedCourseName !== null) {
    filteredList = assignments.filter(a => a.courseName === selectedCourseName);
  }

  const allCount = filteredList.length;
  const pendingCount = filteredList.filter(a => !a.completed).length;
  const completedCount = filteredList.filter(a => a.completed).length;

  allCountBadge.textContent = total;

  countAllEl.textContent = allCount;
  countPendingEl.textContent = pendingCount;
  countCompletedEl.textContent = completedCount;
}

// Escape HTML characters to prevent XSS
function escapeHtml(text) {
  if (!text) return '';
  const map = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  };
  return text.replace(/[&<>"']/g, function(m) { return map[m]; });
}
