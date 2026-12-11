'use strict';

module.exports = {
  async up(query, Sequelize) {
    await query.sequelize.transaction(async transaction => {
      await query.addColumn('Reports', 'resolutionNote', Sequelize.STRING(280), { transaction });
      await query.addColumn('Reports', 'moderatorUsername', Sequelize.STRING(24), { transaction });
    });
  },

  async down(query) {
    await query.sequelize.transaction(async transaction => {
      await query.removeColumn('Reports', 'moderatorUsername', { transaction });
      await query.removeColumn('Reports', 'resolutionNote', { transaction });
    });
  }
};
