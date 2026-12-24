import React, { useState, useEffect } from 'react';
import { 
  Plus, 
  Edit, 
  Trash2, 
  Calendar, 
  Clock, 
  Book, 
  GraduationCap,
  Download,
  Upload,
  Filter
} from 'lucide-react';
import axios from 'axios';
import { Form, Field } from '../components/Form';
import * as XLSX from 'xlsx';
import { saveAs } from 'file-saver';
import { useToast } from './ToastProvider';
import { excelDateToISO } from '../utils/excelDate';
import { formatDay } from '../utils/examDay';
const ExamSchedules = () => {
  const [exams, setExams] = useState([]);
  const [filteredExams, setFilteredExams] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [editingExam, setEditingExam] = useState(null);
  const [activeFilter, setActiveFilter] = useState('all');
  const [uploading, setUploading] = useState(false);
  const [formData, setFormData] = useState({
    date: '',
    time: 'FN',
    subject: '',
    subjectCode: '',
    department: '',
    semester: '',
    type: 'regular'
  });
  const { showToast } = useToast();

  // Uploaded exams can use other names (e.g. CSE), and those must stay editable.
  const departments = [...new Set(['CS', 'CE', 'ME', 'EE', 'EC', 'IT', 'AI&DS', ...exams.map((exam) => exam.department)])];
  const semesters = ['1', '2', '3', '4', '5', '6', '7', '8'];
  const filters = [
    { key: 'all', label: 'All Exams' },
    { key: 'ongoing', label: 'Ongoing' },
    { key: 'thisWeek', label: 'This Week' },
    { key: 'upcoming', label: 'Upcoming' },
    { key: 'completed', label: 'Completed' },
    { key: 'thisMonth', label: 'This Month' }
  ];

  useEffect(() => {
    fetchExams();
  }, []);

  const fetchExams = async () => {
    try {
      const response = await axios.get(`${import.meta.env.VITE_API_URL}/api/exam-schedules`);
      setExams(response.data);
    } catch (error) {
      console.error('Error fetching exams:', error);
    }
  };

  useEffect(() => {
    const today = new Date();
    const thisWeekStart = new Date(today.getFullYear(), today.getMonth(), today.getDate() - today.getDay());
    const thisWeekEnd = new Date(today.getFullYear(), today.getMonth(), today.getDate() - today.getDay() + 6, 23, 59, 59, 999);
    const thisMonthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    const thisMonthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0, 23, 59, 59, 999);

    let filtered = exams;

    switch (activeFilter) {
      case 'ongoing':
        filtered = exams.filter(exam => {
          const examDate = new Date(exam.date);
          return examDate.toDateString() === new Date().toDateString();
        });
        break;
      case 'thisWeek':
        filtered = exams.filter(exam => {
          const examDate = new Date(exam.date);
          return examDate >= thisWeekStart && examDate <= thisWeekEnd;
        });
        break;
      case 'upcoming':
        filtered = exams.filter(exam => new Date(exam.date) > new Date());
        break;
      case 'completed':
        filtered = exams.filter(exam => new Date(exam.date) < new Date());
        break;
      case 'thisMonth':
        filtered = exams.filter(exam => {
          const examDate = new Date(exam.date);
          return examDate >= thisMonthStart && examDate <= thisMonthEnd;
        });
        break;
      default:
        filtered = exams;
    }

    setFilteredExams(filtered);
  }, [exams, activeFilter]);

const handleSubmit = async (e) => {
  e.preventDefault();
  try {
    const parsedDate = new Date(formData.date);
    const adjustedDate = new Date(parsedDate.getTime() - parsedDate.getTimezoneOffset() * 60000);

    const dataToSubmit = {
      ...formData,
      date: adjustedDate.toISOString()
    };

    if (editingExam) {
      await axios.put(`${import.meta.env.VITE_API_URL}/api/exam-schedules/${editingExam._id}`, dataToSubmit);
      showToast('Exam schedule updated successfully', 'success');
    } else {
      await axios.post(`${import.meta.env.VITE_API_URL}/api/exam-schedules`, dataToSubmit);
      showToast('Exam schedule added successfully', 'success');
    }
    fetchExams();
    resetForm();
  } catch (error) {
    console.error('Error saving exam:', error);
    showToast(error.response?.data?.message || 'Error saving exam schedule', 'error');
  }
};

const handleEdit = (exam) => {
  setEditingExam(exam);
  setFormData({
    date: exam.date.split('T')[0],
    time: exam.time,
    subject: exam.subject,
    subjectCode: exam.subjectCode,
    department: exam.department,
    semester: exam.semester,
    type: exam.type
  });
  setShowModal(true);
};

const handleDelete = async (id) => {
  if (window.confirm('Are you sure you want to delete this exam?')) {
    try {
      await axios.delete(`${import.meta.env.VITE_API_URL}/api/exam-schedules/${id}`);
      showToast('Exam schedule deleted', 'success');
      fetchExams();
    } catch (error) {
      console.error('Error deleting exam:', error);
      showToast('Failed to delete exam', 'error');
    }
  }
};

const resetForm = () => {
  setFormData({
    date: '',
    time: 'FN',
    subject: '',
    subjectCode: '',
    department: '',
    semester: '',
    type: 'regular'
  });
  setEditingExam(null);
  setShowModal(false);
};

const handleFileUpload = async (e) => {
  const file = e.target.files[0];
  if (!file) return;

  setUploading(true);
  const reader = new FileReader();

  reader.onload = async (event) => {
    try {
      const workbook = XLSX.read(event.target.result, { type: 'binary' });
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const rows = XLSX.utils.sheet_to_json(worksheet);

      // Send plain "yyyy-MM-dd" dates; rows whose date can't be read are reported, not dropped silently.
      const badRows = [];
      const data = rows
        .map((item, i) => {
          const date = excelDateToISO(item.date);
          if (!date) badRows.push(i + 2);
          return { ...item, date };
        })
        .filter((item) => item.date);

      if (badRows.length) {
        showToast(`Can't read the date in row(s) ${badRows.join(', ')}. Use a date cell or yyyy-mm-dd / dd-mm-yyyy.`, 'error');
        return;
      }
      if (!data.length) {
        showToast('Uploaded file is empty.', 'error');
        return;
      }

      await axios.post(`${import.meta.env.VITE_API_URL}/api/exam-schedules/bulk`, data);
      fetchExams();
      showToast(`Uploaded ${data.length} exam schedules successfully!`, 'success');
    } catch (error) {
      console.error('Error uploading exams:', error);
      showToast('Error uploading exam schedules: ' + (error.response?.data?.message || error.message), 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  reader.readAsBinaryString(file);
};

const downloadTemplate = () => {
  const template = [
    {
      date: '2025-02-15',
      time: 'FN',
      subject: 'Data Structures',
      subjectCode: 'CS301',
      department: 'CS',
      semester: '3',
      type: 'regular'
    },
    {
      date: '15-02-2025',
      time: 'AN',
      subject: 'Algorithms',
      subjectCode: 'CS302',
      department: 'CS',
      semester: '3',
      type: 'regular'
    },
    {
      date: '02/15/2025',
      time: 'FN',
      subject: 'Database Systems',
      subjectCode: 'CS303',
      department: 'CS',
      semester: '3',
      type: 'supply'
    }
  ];

  const ws = XLSX.utils.json_to_sheet(template);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'ExamSchedules');
  const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  saveAs(new Blob([wbout], { type: 'application/octet-stream' }), 'exam_schedules_template.xlsx');
  showToast('Template downloaded with multiple date format examples', 'info');
};

const downloadExams = () => {
  const ws = XLSX.utils.json_to_sheet(filteredExams);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'ExamSchedules');
  const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  saveAs(new Blob([wbout], { type: 'application/octet-stream' }), 'exam_schedules.xlsx');
  showToast('Exam schedule exported', 'info');
};

const getStatusColor = (date) => {
  const examDate = new Date(date);
  const today = new Date();

  if (examDate.toDateString() === today.toDateString()) {
    return 'bg-yellow-100 text-yellow-800';
  } else if (examDate > today) {
    return 'bg-blue-100 text-blue-800';
  } else {
    return 'bg-green-100 text-green-800';
  }
};

const getStatusText = (date) => {
  const examDate = new Date(date);
  const today = new Date();

  if (examDate.toDateString() === today.toDateString()) {
    return 'Ongoing';
  } else if (examDate > today) {
    return 'Upcoming';
  } else {
    return 'Completed';
  }
};


  return (
    <div className="p-4 sm:p-6 lg:p-8 min-h-screen bg-[#f5f7fa] text-sm">
      <div className="flex flex-wrap justify-between items-center gap-4 mb-8">
        <div>
          <h1 className="page-title mb-1">Exam Schedules</h1>
          <p className="text-gray-600">Manage examination schedules and timetables</p>
        </div>
        <div className="flex flex-wrap gap-2 sm:gap-4">
          <button
            onClick={downloadTemplate}
            className="btn btn-plain"
          >
            <Download className="h-5 w-5" />
            <span>Template</span>
          </button>
          <button
            onClick={downloadExams}
            className="btn btn-plain"
          >
            <Download className="h-5 w-5" />
            <span>Export</span>
          </button>
          <button
            onClick={() => setShowModal(true)}
            className="btn btn-primary"
          >
            <Plus className="h-5 w-5" />
            <span>Add Exam</span>
          </button>
        </div>
      </div>

      <div className="ui-card p-6 mb-8">
        <h2 className="section-title mb-4">Upload Exam Schedules from Excel</h2>
        <div className="flex items-center space-x-4">
          <input
            type="file"
            accept=".xlsx,.xls"
            onChange={handleFileUpload}
            className="hidden"
            id="exam-upload"
            key={Date.now()}
          />
          <label
            htmlFor="exam-upload"
            className={`btn btn-plain ${uploading ? 'opacity-50 cursor-not-allowed' : ''}`}
          >
            <Upload className="h-5 w-5" />
            <span>{uploading ? 'Uploading...' : 'Upload Excel'}</span>
          </label>
          <p className="text-gray-600">Upload Excel file with exam schedule data</p>
        </div>
      </div>

      <div className="ui-card p-6 mb-8">
        <div className="flex items-center space-x-4 mb-4">
          <Filter className="h-5 w-5 text-gray-600" />
          <h2 className="section-title">Filter Exams</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          {filters.map((filter) => (
            <button
              key={filter.key}
              onClick={() => setActiveFilter(filter.key)}
              aria-pressed={activeFilter === filter.key}
              className={`btn ${activeFilter === filter.key ? 'btn-primary' : 'btn-plain'}`}
            >
              {filter.label}
            </button>
          ))}
        </div>
        <p className="mt-4 text-gray-600">
          Showing {filteredExams.length} of {exams.length} exams
        </p>
      </div>

      <div className="ui-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-4 text-left text-sm font-semibold text-gray-700">Date</th>
                <th className="px-6 py-4 text-left text-sm font-semibold text-gray-700">Time</th>
                <th className="px-6 py-4 text-left text-sm font-semibold text-gray-700">Subject</th>
                <th className="px-6 py-4 text-left text-sm font-semibold text-gray-700">Code</th>
                <th className="px-6 py-4 text-left text-sm font-semibold text-gray-700">Department</th>
                <th className="px-6 py-4 text-left text-sm font-semibold text-gray-700">Semester</th>
                <th className="px-6 py-4 text-left text-sm font-semibold text-gray-700">Type</th>
                <th className="px-6 py-4 text-left text-sm font-semibold text-gray-700">Status</th>
                <th className="px-6 py-4 text-left text-sm font-semibold text-gray-700">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {[...filteredExams]
              .sort((a, b) => new Date(b.date) - new Date(a.date))
              .map((exam) => (
                <tr key={exam._id} className="hover:bg-gray-50">
                  <td className="px-6 py-4">
                    <div className="flex items-center space-x-2">
                      <Calendar className="h-4 w-4 text-gray-600" />
                      <span>{formatDay(exam.date)}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                      exam.time === 'FN' ? 'bg-blue-100 text-blue-800' : 'bg-purple-100 text-purple-800'
                    }`}>
                      {exam.time}
                    </span>
                  </td>
                  <td className="px-6 py-4 font-medium">{exam.subject}</td>
                  <td className="px-6 py-4 text-gray-600">{exam.subjectCode}</td>
                  <td className="px-6 py-4">{exam.department}</td>
                  <td className="px-6 py-4">{exam.semester}</td>
                  <td className="px-6 py-4">
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                      exam.type === 'regular' ? 'bg-green-100 text-green-800' : 'bg-orange-100 text-orange-800'
                    }`}>
                      {exam.type}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(exam.date)}`}>
                      {getStatusText(exam.date)}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex -mx-2">
                      <button
                        onClick={() => handleEdit(exam)}
                        aria-label={`Edit ${exam.subject}`}
                        className="p-2 text-[#1e3a8a] hover:bg-[#eceff4] rounded-lg transition-colors"
                      >
                        <Edit className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(exam._id)}
                        aria-label={`Delete ${exam.subject}`}
                        className="p-2 text-red-600 hover:bg-red-100 rounded-lg transition-colors"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <h2 className="section-title mb-6">
              {editingExam ? 'Edit Exam Schedule' : 'Add New Exam Schedule'}
            </h2>
            
            <Form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Field name="date" label="Date" required>
                  <input
                    type="date"
                    value={formData.date}
                    onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1e3a8a] focus:border-transparent"
                  />
                </Field>

                <Field name="time" label="Time" required>
                  <select
                    value={formData.time}
                    onChange={(e) => setFormData({ ...formData, time: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1e3a8a] focus:border-transparent"
                  >
                    <option value="FN">Forenoon (FN)</option>
                    <option value="AN">Afternoon (AN)</option>
                  </select>
                </Field>
              </div>

              <Field name="subject" label="Subject" required>
                <input
                  type="text"
                  value={formData.subject}
                  onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1e3a8a] focus:border-transparent"
                />
              </Field>

              <Field name="subjectCode" label="Subject Code" required>
                <input
                  type="text"
                  value={formData.subjectCode}
                  onChange={(e) => setFormData({ ...formData, subjectCode: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1e3a8a] focus:border-transparent"
                />
              </Field>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Field name="department" label="Department" required>
                  <select
                    value={formData.department}
                    onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1e3a8a] focus:border-transparent"
                  >
                    <option value="">Select Department</option>
                    {departments.map((dept) => (
                      <option key={dept} value={dept}>{dept}</option>
                    ))}
                  </select>
                </Field>

                <Field name="semester" label="Semester" required>
                  <select
                    value={formData.semester}
                    onChange={(e) => setFormData({ ...formData, semester: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1e3a8a] focus:border-transparent"
                  >
                    <option value="">Select Semester</option>
                    {semesters.map((sem) => (
                      <option key={sem} value={sem}>{sem}</option>
                    ))}
                  </select>
                </Field>
              </div>

              <Field name="type" label="Type" required>
                <select
                  value={formData.type}
                  onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1e3a8a] focus:border-transparent"
                >
                  <option value="regular">Regular</option>
                  <option value="supply">Supply</option>
                </select>
              </Field>
              
              <div className="flex space-x-4 pt-4">
                <button
                  type="submit"
                  className="flex-1 btn btn-primary"
                >
                  {editingExam ? 'Update' : 'Add'} Exam
                </button>
                <button
                  type="button"
                  onClick={resetForm}
                  className="flex-1 btn btn-plain"
                >
                  Cancel
                </button>
              </div>
            </Form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ExamSchedules;