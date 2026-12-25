import express from 'express';
import {
  getAllFacultyAllocations,
  getFacultyAllocationById,
  createFacultyAllocation,
  updateFacultyAllocation,
  deleteFacultyAllocation,
  getStaff,
  replaceFacultyAllocations,
  notifyAllocatedFaculties
} from '../controllers/facultyAllocationController.js';
import { authorize } from '../middleware/auth.js';

const router = express.Router();

router.get('/', getAllFacultyAllocations);
router.get('/staff', authorize('admin'), getStaff); // before /:id, which would match it too
router.get('/:id', getFacultyAllocationById);
router.post('/', createFacultyAllocation);
router.put('/:id', updateFacultyAllocation);
router.delete('/:id', deleteFacultyAllocation);
router.post('/replace', replaceFacultyAllocations);
router.post('/notify', notifyAllocatedFaculties);


export default router;