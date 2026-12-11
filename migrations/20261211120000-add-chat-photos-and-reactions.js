'use strict';

module.exports = {
  async up(query, Sequelize) {
    await query.sequelize.transaction(async transaction => {
      await query.addColumn('DirectMessages', 'image', Sequelize.JSONB, { transaction });
      await query.addColumn('DirectMessages', 'reactions', {
        type: Sequelize.JSONB, allowNull: false, defaultValue: {}
      }, { transaction });
    });
  },

  async down(query) {
    await query.sequelize.transaction(async transaction => {
      await query.removeColumn('DirectMessages', 'reactions', { transaction });
      await query.removeColumn('DirectMessages', 'image', { transaction });
    });
  }
};
