const { connectDB } = require('../config/db');
const { seedDefaultUsers } = require('./seed');
const User = require('../models/User');
const Section = require('../models/Section');

async function syncUsers() {
  await connectDB();

  const del = await User.deleteMany({
    username: {
      $in: ['teacher1', 'cr_3a', 'gr_3a', 'cr_3b', 'gr_3b', 'cr_3c', 'gr_3c'],
    },
  });

  await User.updateOne({ username: 'seshu' }, { $set: { name: 'Seshu Mam' } });
  await User.updateOne({ username: 'hod' }, { $set: { name: 'HOD Mam' } });
  await Section.updateMany({}, { $set: { classTeacher: null, classTeacherName: null } });

  await seedDefaultUsers();

  const users = await User.find({}, 'name username role assignedSection').lean();
  console.log('Deleted old accounts:', del.deletedCount);
  console.log('Current users:', users);
  process.exit(0);
}

syncUsers().catch((err) => {
  console.error(err);
  process.exit(1);
});
