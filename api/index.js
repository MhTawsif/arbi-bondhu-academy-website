const { app, ready } = require('../server');

module.exports = async (req, res) => {
  try {
    await ready;
  } catch (err) {
    console.error('Database migration failed:', err);
    res.status(500).send('সার্ভারে সমস্যা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।');
    return;
  }
  app(req, res);
};
