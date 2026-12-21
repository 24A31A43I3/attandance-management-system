const studentPortalService = require('../services/studentPortalService');

async function getMyAttendance(req, res, next) {
  try {
    const data = await studentPortalService.getMyAttendanceHistory(req.user);
    return res.json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

async function createComplaint(req, res, next) {
  try {
    const complaint = await studentPortalService.createComplaint(req.user, req.body);
    return res.status(201).json({
      success: true,
      message: 'Complaint submitted successfully.',
      data: { complaint },
    });
  } catch (err) {
    return next(err);
  }
}

async function getMyComplaints(req, res, next) {
  try {
    const data = await studentPortalService.getMyComplaints(req.user);
    return res.json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

async function listAllComplaints(req, res, next) {
  try {
    const data = await studentPortalService.listAllComplaints(req.query);
    return res.json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

async function updateComplaintStatus(req, res, next) {
  try {
    const complaint = await studentPortalService.updateComplaintStatus(
      req.params.id,
      req.body,
      req.user
    );
    return res.json({
      success: true,
      message: 'Complaint updated successfully.',
      data: { complaint },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getMyAttendance,
  createComplaint,
  getMyComplaints,
  listAllComplaints,
  updateComplaintStatus,
};
