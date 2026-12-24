const Section = require('../models/Section');
const Student = require('../models/Student');
const { ROLES } = require('../config/constants');
const { getTodayIST } = require('../utils/dateUtils');

async function listSections(req, res, next) {
  try {
    const filter = { isActive: true };
    if (req.user.role === ROLES.CR || req.user.role === ROLES.GR) {
      filter.code = req.user.assignedSection;
    } else if (req.user.role === ROLES.TEACHER) {
      filter.classTeacher = req.user._id;
    }

    const [sections, counts] = await Promise.all([
      Section.find(filter).sort({ year: 1, sectionName: 1 }).lean(),
      Student.aggregate([
        { $match: { isActive: true } },
        { $group: { _id: '$sectionCode', registeredCount: { $sum: 1 } } },
      ]),
    ]);

    const countMap = new Map(counts.map((c) => [c._id, c.registeredCount]));

    res.status(200).json({
      success: true,
      data: {
        todayIST: getTodayIST(),
        sections: sections.map((s) => ({
          ...s,
          registeredCount: countMap.get(s.code) || 0,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listSections,
};
